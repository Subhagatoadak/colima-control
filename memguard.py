"""Memory guard: VM memory/pressure readings, reclaim, swap, cleanup and dynamic container limits.

Every command is a fixed argument list or a fixed script piped over `colima ssh`; the only user-supplied
values are validated integers and cleanup category names from an allowlist. Volumes are never pruned.
"""
import json, platform, re, time
import ai

# One SSH round trip collects everything the guard needs from inside the VM.
PROBE = r"""cat /proc/meminfo
echo '--psi--'; cat /proc/pressure/memory 2>/dev/null || true
echo '--swaps--'; cat /proc/swaps
echo '--df--'; df -Pk /var/lib/docker 2>/dev/null | tail -1 || true
"""
# Drop clean page cache, dentries and inodes, then ask the kernel to compact free memory.
RECLAIM = "sync; echo 3 > /proc/sys/vm/drop_caches; echo 1 > /proc/sys/vm/compact_memory 2>/dev/null || true\n"
SWAPFILE = "/colima-control.swap"
SWAP = r"""set -e
F=%(file)s; MB="$1"
if [ "$MB" -eq 0 ]; then
  if grep -q "^$F " /proc/swaps; then swapoff "$F"; fi
  rm -f "$F"; echo "Swap disabled"; exit 0
fi
want=$((MB*1024*1024)); cur=$(stat -c %%s "$F" 2>/dev/null || echo 0)
if [ "$cur" -ne "$want" ]; then
  if grep -q "^$F " /proc/swaps; then swapoff "$F"; fi
  rm -f "$F"
  fallocate -l "${MB}M" "$F" 2>/dev/null || dd if=/dev/zero of="$F" bs=1M count="$MB" status=none
  chmod 600 "$F"; mkswap "$F" >/dev/null
fi
grep -q "^$F " /proc/swaps || swapon "$F"
sysctl -q vm.swappiness=20 || true
echo "Swap active: ${MB} MiB"
""" % {"file": SWAPFILE}

# Cleanup categories. Volumes are intentionally absent: deleting them loses data.
CLEANUP = {
    "build-cache": (["builder", "prune", "-a", "-f"], "All unused build cache"),
    "dangling-images": (["image", "prune", "-f"], "Untagged (dangling) images"),
    "stopped-containers": (["container", "prune", "-f"], "Stopped containers"),
    "unused-images": (["image", "prune", "-a", "-f"], "Images not used by any container"),
    "networks": (["network", "prune", "-f"], "Unused networks"),
}
DEFAULTS = {
    "enabled": False,            # background guard on/off
    "min_available_mb": 400,     # reclaim when VM MemAvailable drops below this
    "psi_threshold": 10.0,       # ...or when memory pressure (some avg10 %) exceeds this
    "auto_reclaim": True,        # drop caches + compact under pressure
    "auto_grow": False,          # raise container limits near their ceiling
    "grow_at_percent": 90,
    "grow_step_percent": 25,
    "max_limit_mb": 2048,
    "swap_mb": 0,                # 0 = no swap file; re-applied after VM restarts while guard runs
    "disk_clean_percent": 0,     # 0 = off; prune build cache + dangling images above this disk use
    "maint_hour": -1,            # daily maintenance hour (0-23, local time); -1 = off
    "maint_level": "standard",   # memory | standard | complete
}
MAINT_LEVELS = {"memory": [], "standard": ["build-cache", "dangling-images"], "complete": list(CLEANUP)}
LIMITS = {"min_available_mb": (64, 32768), "psi_threshold": (1, 100), "grow_at_percent": (50, 99),
          "grow_step_percent": (5, 200), "max_limit_mb": (64, 65536), "swap_mb": (0, 16384), "disk_clean_percent": (0, 99), "maint_hour": (-1, 23)}
COOLDOWN = 120


def parse_probe(text):
    mem, psi, swaps, disk = {}, {}, [], {}
    section = "mem"
    for line in text.splitlines():
        if line.startswith("--") and line.endswith("--"):
            section = line.strip("-"); continue
        if section == "mem":
            m = re.match(r"(\w+):\s+(\d+)", line)
            if m: mem[m.group(1)] = int(m.group(2)) // 1024  # kB -> MiB
        elif section == "psi" and line.startswith("some"):
            psi = {k: float(v) for k, v in re.findall(r"(avg\d+)=([\d.]+)", line)}
        elif section == "swaps" and line.startswith("/"):
            f = line.split()
            swaps.append({"file": f[0], "size_mb": int(f[2]) // 1024, "used_mb": int(f[3]) // 1024})
        elif section == "df" and line.strip():
            f = line.split()
            if len(f) >= 5 and f[1].isdigit():
                disk = {"size_mb": int(f[1]) // 1024, "used_mb": int(f[2]) // 1024, "percent": int(f[4].rstrip("%"))}
    return {
        "total_mb": mem.get("MemTotal", 0), "available_mb": mem.get("MemAvailable", 0),
        "free_mb": mem.get("MemFree", 0), "cache_mb": mem.get("Cached", 0) + mem.get("Buffers", 0),
        "swap_total_mb": mem.get("SwapTotal", 0), "swap_free_mb": mem.get("SwapFree", 0),
        "psi": psi, "swaps": swaps, "disk": disk,
    }


def mb(text):
    """'12.5MiB' / '1.9GiB' / '800kB' -> MiB."""
    m = re.match(r"([\d.]+)\s*([KMGT]?i?B)", text.strip(), re.I)
    if not m: return 0.0
    scale = {"b": 1 / 1048576, "kb": 1 / 1024, "kib": 1 / 1024, "mb": 1, "mib": 1, "gb": 1024, "gib": 1024, "tb": 1048576, "tib": 1048576}
    return float(m.group(1)) * scale.get(m.group(2).lower(), 0)


class MemoryGuard:
    def __init__(self, adv):
        self.a, self.c = adv, adv.c
        self.settings = {**DEFAULTS, **adv.load("memguard.json", {})}
        self.last = {}          # action name -> monotonic time
        self.history = []       # recent (time, available_mb, psi) samples for the UI
        self.ai = ai.Gemini(adv.root)

    # ---- VM access -------------------------------------------------------------------------
    def ssh(self, script, *args, timeout=60):
        # cwd="/": `colima ssh` cds into the host cwd inside the VM, which fails for unmounted or privacy-protected folders.
        return self.c.run(self.c.COLIMA + ["ssh", "--", "sudo", "sh", "-s", "--", *args], timeout, input=script, cwd="/")

    def probe(self):
        r = self.ssh(PROBE, timeout=20)
        if not r["ok"]: raise ValueError(r.get("error") or "Colima VM is not reachable; is it running?")
        return parse_probe(r["output"])

    def reclaim(self):
        before = self.probe()
        r = self.ssh(RECLAIM)
        if not r["ok"]: raise ValueError(r.get("error") or "Reclaim failed")
        after = self.probe()
        freed = after["free_mb"] - before["free_mb"]
        msg = (f"Reclaimed VM memory: free {before['free_mb']} → {after['free_mb']} MiB ({freed:+d} MiB), "
               f"page cache {before['cache_mb']} → {after['cache_mb']} MiB, available {after['available_mb']} MiB")
        self.a.log(msg)
        return {"before": before, "after": after, "freed_mb": freed, "message": msg}

    def set_swap(self, size):
        size = int(size)
        lo, hi = LIMITS["swap_mb"]
        if not lo <= size <= hi: raise ValueError("Swap must be 0–16384 MiB")
        r = self.ssh(SWAP, str(size), timeout=300)
        if not r["ok"]: raise ValueError(r.get("error") or r.get("output") or "Swap change failed")
        self.a.log(r["output"].strip() or "Swap updated")
        return r

    # ---- cleanup ---------------------------------------------------------------------------
    def cleanup_commands(self, categories):
        if not isinstance(categories, list) or not categories: raise ValueError("Choose at least one cleanup category")
        bad = [c for c in categories if c not in CLEANUP]
        if bad: raise ValueError("Unknown cleanup category: " + ", ".join(map(str, bad)))
        return [self.c.DOCKER + CLEANUP[c][0] for c in dict.fromkeys(categories)]

    def reclaimable(self):
        r = self.c.rows(["system", "df"])
        return r.get("rows", []) if r["ok"] else []

    # ---- dynamic container limits ----------------------------------------------------------
    def containers(self):
        r = self.c.rows(["stats", "--no-stream"])
        if not r["ok"]: return []
        out = []
        for s in r["rows"]:
            used, _, limit = s.get("MemUsage", "").partition("/")
            out.append({"id": s.get("ID"), "name": s.get("Name"), "used_mb": round(mb(used), 1),
                        "limit_mb": round(mb(limit), 1), "percent": float(str(s.get("MemPerc", "0")).rstrip("%") or 0)})
        return out

    def hard_limit_mb(self, cid):
        r = self.c.run(self.c.DOCKER + ["inspect", "--format", "{{.HostConfig.Memory}}", self.c.identifier(cid)])
        return int(r["output"].strip() or 0) // 1048576 if r["ok"] else 0

    def grow(self, vm):
        s = self.settings
        headroom = vm["available_mb"] - s["min_available_mb"]
        changes = []
        for ct in self.containers():
            if ct["percent"] < s["grow_at_percent"] or headroom <= 0: continue
            limit = self.hard_limit_mb(ct["id"])
            if not limit or limit >= s["max_limit_mb"]: continue  # unlimited containers are not touched
            new = min(int(limit * (1 + s["grow_step_percent"] / 100)) + 1, s["max_limit_mb"], limit + headroom)
            if new <= limit: continue
            r = self.c.run(self.c.DOCKER + ["update", "--memory", f"{new}m", "--memory-swap", f"{new}m", self.c.identifier(ct["id"])])
            if r["ok"]:
                headroom -= new - limit
                changes.append(f"{ct['name']}: {limit} → {new} MiB")
                self.a.log(f"Memory guard raised {ct['name']} limit {limit} → {new} MiB ({ct['percent']:.0f}% used)")
            else:
                self.a.log(f"Memory guard could not raise {ct['name']}: {(r.get('error') or '')[:150]}")
        return changes

    # ---- background loop -------------------------------------------------------------------
    def due(self, key):
        if time.monotonic() - self.last.get(key, -1e9) < COOLDOWN: return False
        self.last[key] = time.monotonic(); return True

    def tick(self):
        s = self.settings
        if not s["enabled"]: return
        try: vm = self.probe()
        except ValueError: return  # VM stopped; nothing to guard
        self.history = (self.history + [{"t": time.strftime("%H:%M:%S"), "available_mb": vm["available_mb"], "psi": vm["psi"].get("avg10", 0)}])[-120:]
        if s["swap_mb"] and not any(x["file"] == SWAPFILE for x in vm["swaps"]) and self.due("swap"):
            try: self.set_swap(s["swap_mb"])
            except ValueError as e: self.a.log("Memory guard swap failed: " + str(e)[:150])
        pressured = vm["available_mb"] < s["min_available_mb"] or vm["psi"].get("avg10", 0) > s["psi_threshold"]
        if pressured and s["auto_reclaim"] and self.due("reclaim"):
            try: vm = self.reclaim()["after"]
            except ValueError as e: self.a.log("Memory guard reclaim failed: " + str(e)[:150])
        if s["auto_grow"]: self.grow(vm)
        pct = vm["disk"].get("percent", 0)
        if s["disk_clean_percent"] and pct >= s["disk_clean_percent"] and self.due("disk"):
            self.a.log(f"Memory guard: VM disk at {pct}%, pruning build cache and dangling images")
            self.a.disk.clean_job(["build-cache", "dangling-images"], trim=True)

    def maintenance_tick(self, now=None):
        """Daily maintenance at the chosen hour. Independent of the guard toggle; runs at most once per day."""
        s = self.settings
        if s["maint_hour"] < 0: return False
        now = now or time.localtime()
        today = time.strftime("%Y-%m-%d", now)
        if now.tm_hour != s["maint_hour"] or self.a.load("maintenance.json", {}).get("last") == today: return False
        self.a.save("maintenance.json", {"last": today})
        try: msg = self.reclaim()["message"]
        except ValueError as e: msg = "memory reclaim skipped (" + str(e)[:80] + ")"
        cats = MAINT_LEVELS[s["maint_level"]]
        if cats: self.a.disk.clean_job(cats, logs=s["maint_level"] == "complete", trim=True)
        self.a.log(f"Scheduled maintenance ({s['maint_level']}): {msg}" + (f"; cleanup: {', '.join(cats)}" if cats else ""))
        return True

    # ---- API -------------------------------------------------------------------------------
    def save_settings(self, d):
        new = dict(self.settings)
        for k, default in DEFAULTS.items():
            if k not in d: continue
            v = d[k]
            if isinstance(default, bool): new[k] = v is True
            elif k == "maint_level":
                if v not in MAINT_LEVELS: raise ValueError("maint_level must be memory, standard or complete")
                new[k] = v
            else:
                v = type(default)(v); lo, hi = LIMITS[k]
                if not lo <= v <= hi: raise ValueError(f"{k} must be between {lo} and {hi}")
                new[k] = v
        swap_changed = new["swap_mb"] != self.settings["swap_mb"]
        self.settings = new; self.a.save("memguard.json", new)
        out = "Memory guard settings saved."
        if swap_changed:
            try: out += " " + self.set_swap(new["swap_mb"])["output"].strip()
            except ValueError as e: out += " Swap will be applied when the VM is reachable: " + str(e)[:150]
        return out

    def host(self):
        """macOS host memory: total and system-wide free percentage from memory_pressure."""
        if platform.system() != "Darwin": return {}
        total = self.c.run(["sysctl", "-n", "hw.memsize"], 5)
        mp = self.c.run(["memory_pressure", "-Q"], 10)
        m = re.search(r"free percentage:\s*(\d+)%", mp.get("output", ""))
        return {"total_mb": int(total["output"].strip()) // 1048576 if total["ok"] and total["output"].strip().isdigit() else 0,
                "free_percent": int(m.group(1)) if m else None}

    def status(self):
        try: vm, vm_error = self.probe(), ""
        except ValueError as e: vm, vm_error = None, str(e)
        advice = []
        if vm:
            if vm["available_mb"] < self.settings["min_available_mb"]:
                advice.append("VM memory is low. Free memory now, add swap, or stop idle workloads.")
            if vm["psi"].get("avg60", 0) > 20:
                advice.append("Sustained memory pressure: the VM needs more RAM. Stop Colima and restart it with more memory in Overview.")
            if not vm["swap_total_mb"]:
                advice.append("The VM has no swap, so the kernel OOM-kills containers when RAM runs out. A 1–2 GiB swap file turns that into a slowdown instead.")
            if vm["total_mb"] and vm["available_mb"] > vm["total_mb"] * 0.7:
                advice.append("Most VM memory is unused. If your Mac is under pressure, restart Colima with less RAM to return it to macOS.")
        return {"vm": vm, "vm_error": vm_error, "host": self.host(), "ai": self.ai.status(), "settings": self.settings, "history": self.history,
                "containers": self.containers(), "reclaimable": self.reclaimable(), "advice": advice,
                "categories": {k: v[1] for k, v in CLEANUP.items()}}

    # ---- Gemini troubleshooting ------------------------------------------------------------
    def ai_evidence(self, problem=""):
        """Allowlisted snapshot for the model: numbers and states only."""
        st = self.status()
        usage = {c["name"]: c for c in st["containers"]}
        containers = []
        ids = self.c.run(self.c.DOCKER + ["ps", "-aq"])
        ids = [self.c.identifier(i) for i in ids["output"].split()[:50]] if ids["ok"] else []
        if ids:
            r = self.c.run(self.c.DOCKER + ["inspect"] + ids)
            for info in (json.loads(r["output"]) if r["ok"] else []):
                s, h, name = info.get("State", {}), info.get("HostConfig", {}), info.get("Name", "").lstrip("/")
                u = usage.get(name, {})
                containers.append({"name": name, "image": (info.get("Config") or {}).get("Image"), "state": s.get("Status"),
                                   "oom_killed": s.get("OOMKilled"), "exit_code": s.get("ExitCode"), "restart_count": info.get("RestartCount"),
                                   "restart_policy": (h.get("RestartPolicy") or {}).get("Name"),
                                   "mem_limit_mb": (h.get("Memory") or 0) // 1048576 or None, "mem_reservation_mb": (h.get("MemoryReservation") or 0) // 1048576 or None,
                                   "mem_used_mb": u.get("used_mb"), "mem_percent_of_limit": u.get("percent")})
        vm = st["vm"]
        return {"vm": vm and {k: vm[k] for k in ("total_mb", "available_mb", "free_mb", "cache_mb", "swap_total_mb", "swap_free_mb", "psi", "disk")},
                "vm_error": st["vm_error"][:300] or None, "mac_host": st["host"],
                "guard_settings": self.settings, "docker_disk": [{k: r.get(k) for k in ("Type", "TotalCount", "Active", "Size", "Reclaimable")} for r in st["reclaimable"]],
                "available_samples": st["history"][-20:], "containers": containers,
                "user_description": (problem or "")[:1000] or None}

    def ai_troubleshoot(self, problem=""):
        ev = self.ai_evidence(problem)
        prompt = "Diagnose this memory snapshot and recommend fixes.\n<snapshot>\n" + json.dumps(ev, indent=1) + "\n</snapshot>"
        raw = self.ai.generate(prompt, ai.SCHEMA)
        try: advice = json.loads(raw)
        except ValueError: raise ValueError("Gemini returned invalid JSON")
        advice = ai.validate(advice, {c["name"] for c in ev["containers"]}, set(CLEANUP))
        self.a.log(f"Gemini memory review: risk {advice['risk']}, {len(advice['recommendations'])} recommendation(s)")
        return advice

    def action(self, d):
        a = d["action"]
        if a == "memguard-ai-status": return self.a.result(**self.ai.status())
        if a == "memguard-ai-key": return self.a.result(self.ai.save_key(d.get("key")))
        if a == "memguard-ai-preview":
            return self.a.result(json.dumps(self.ai_evidence(d.get("problem", "")), indent=2))
        if a == "memguard-ai":
            advice = self.ai_troubleshoot(d.get("problem", ""))
            return self.a.result(advice["summary"], advice=advice)
        if a == "memguard-status": return self.a.result(**self.status())
        if a == "memguard-quick":  # one SSH round trip, for status bars and the home page
            try: return self.a.result(vm=self.probe(), settings=self.settings)
            except ValueError as e: return {"ok": False, "error": str(e), "vm": None}
        if a == "memguard-get-settings": return self.a.result(settings=self.settings)
        if a == "memguard-reclaim":
            r = self.reclaim(); return self.a.result(r["message"], **r)
        if a == "memguard-settings": return self.a.result(self.save_settings(d.get("settings") or {}))
        if a == "memguard-clean-all":
            # Complete cleanup: free VM memory, then prune every category. Volumes are never included.
            if d.get("approved") is not True: raise ValueError("Explicit approval required")
            try: freed = self.reclaim()["message"]
            except ValueError: freed = "VM memory not reclaimed (VM not reachable)."
            self.a.log("Complete cleanup started")
            r = self.a.job(self.cleanup_commands(list(CLEANUP)))
            return {**r, "output": freed + " Docker cleanup job started."}
        if a == "memguard-clean":
            if d.get("approved") is not True: raise ValueError("Explicit approval required")
            cmds = self.cleanup_commands(d.get("categories"))
            self.a.log("Cleanup started: " + ", ".join(d["categories"]))
            return self.a.job(cmds)
        raise ValueError("Unknown memory guard action")
