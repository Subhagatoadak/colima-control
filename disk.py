"""Docker disk: usage breakdown, container log cleanup, and returning freed space to macOS (fstrim).

Deleting images or caches frees space *inside* the VM's disk image, but the sparse image file on the Mac only
shrinks after the VM issues TRIM/discard. Everything here is a fixed script piped over `colima ssh`; the only
inputs are validated 64-hex container IDs. Volumes are never touched.
"""
import os, re, shutil
from pathlib import Path

LOGS = r"""for f in /var/lib/docker/containers/*/*-json.log; do
  [ -f "$f" ] && echo "$(stat -c %s "$f") $(basename "$(dirname "$f")")"
done
"""
CLEAR_LOGS = r"""for id in "$@"; do
  f="/var/lib/docker/containers/$id/$id-json.log"
  [ -f "$f" ] && truncate -s 0 "$f" && echo "Cleared log of ${id%"${id#????????????}"}"
done
"""
TRIM = "sync; fstrim -v /var/lib/docker 2>&1 || true; fstrim -v / 2>&1 || true\n"
HEX64 = re.compile(r"[0-9a-f]{64}")


class Disk:
    def __init__(self, adv):
        self.a, self.c = adv, adv.c

    # ---- Mac side ----------------------------------------------------------------------------
    def mac_files(self):
        inst = "colima" if self.c.PROFILE == "default" else "colima-" + self.c.PROFILE
        lima = Path.home() / ".colima" / "_lima"
        return [p for p in (lima / "_disks" / inst / "datadisk", lima / inst / "disk", lima / inst / "diffdisk") if p.is_file()]

    def mac(self):
        files = []
        for p in self.mac_files():
            st = p.stat(); real = str(p.resolve())
            files.append({"name": p.name, "allocated": st.st_blocks * 512, "apparent": st.st_size,
                          "external": real.startswith("/Volumes/"), "where": real.split("/")[2] if real.startswith("/Volumes/") else "Mac"})
        du = shutil.disk_usage(Path.home())
        data = next((f["allocated"] for f in files if f["name"] in ("datadisk", "diffdisk")), None)
        # "allocated" = space taken on the Mac itself; a disk moved to an external drive does not count
        return {"files": files, "allocated": sum(f["allocated"] for f in files if not f["external"]), "data_allocated": data,
                "data_external": next((f["where"] for f in files if f["name"] == "datadisk" and f["external"]), None), "mac_free": du.free, "mac_total": du.total}

    # ---- VM side -----------------------------------------------------------------------------
    def logs(self):
        r = self.a.guard.ssh(LOGS, timeout=30)
        if not r["ok"]: return []
        sizes = {}
        for line in r["output"].splitlines():
            size, _, cid = line.partition(" ")
            if size.isdigit() and HEX64.fullmatch(cid): sizes[cid] = int(size)
        ps = self.c.rows(["ps", "-a", "--no-trunc"])
        names = {x.get("ID"): x.get("Names") for x in ps.get("rows") or []}
        return sorted(({"id": k, "name": names.get(k, k[:12]), "bytes": v} for k, v in sizes.items()), key=lambda x: -x["bytes"])

    def clear_logs(self, ids):
        ids = [i for i in ids if isinstance(i, str) and HEX64.fullmatch(i)]
        if not ids: raise ValueError("No container logs to clear")
        r = self.a.guard.ssh(CLEAR_LOGS, *ids[:500], timeout=120)
        if not r["ok"]: raise ValueError(r.get("error") or "Could not clear logs")
        self.a.log(f"Cleared {len(ids)} container log(s)")
        return r

    def trim(self):
        before = self.mac()["allocated"]
        r = self.a.guard.ssh(TRIM, timeout=600)
        if not r["ok"]: raise ValueError(r.get("error") or "fstrim failed")
        after = self.mac()["allocated"]
        msg = f"Returned {max(0, before - after) / 1e9:.1f} GB to macOS. Disk image now uses {after / 1e9:.1f} GB on your Mac."
        self.a.log(msg)
        return {"output": (r["output"].strip() + "\n" + msg).strip(), "freed": max(0, before - after), "message": msg}

    def status(self):
        try: vm = self.a.guard.probe()
        except ValueError as e: return {"ok": False, "error": str(e), "mac": self.mac()}
        df = self.c.rows(["system", "df"])
        im = self.c.rows(["image", "ls"])
        images = sorted(im.get("rows") or [], key=lambda x: -_bytes(x.get("Size")))[:8]
        logs = self.logs()
        return {"ok": True, "vm": vm["disk"], "mac": self.mac(), "breakdown": df.get("rows") or [], "largest": images,
                "logs": logs[:50], "logs_total": sum(x["bytes"] for x in logs), "auto_clean_percent": self.a.guard.settings["disk_clean_percent"]}

    # ---- composite cleanup as a background job --------------------------------------------------
    def clean_job(self, categories, logs=False, trim=True, reclaim=False):
        steps = self.a.guard.cleanup_commands(categories) if categories else []
        ssh = self.c.COLIMA + ["ssh", "--", "sudo", "sh", "-s", "--"]
        if logs:
            ids = [x["id"] for x in self.logs() if x["bytes"] > 0]
            if ids: steps.append({"args": ssh + ids[:500], "input": CLEAR_LOGS, "cwd": "/"})
        if reclaim:
            from memguard import RECLAIM
            steps.append({"args": ssh, "input": RECLAIM, "cwd": "/"})
        if trim: steps.append({"args": ssh, "input": TRIM, "cwd": "/"})
        if not steps: raise ValueError("Choose at least one thing to clean")
        self.a.log("Disk cleanup started: " + ", ".join(categories + (["logs"] if logs else []) + (["trim"] if trim else [])))
        return self.a.job(steps)

    def action(self, d):
        a = d["action"]
        if a == "disk-status": return self.status()
        if a == "disk-clear-logs":
            ids = [x["id"] for x in self.logs()] if d.get("all") else d.get("ids") or []
            return self.a.result(self.clear_logs(ids)["output"].strip() or "Logs cleared")
        if a == "disk-trim": return self.a.result(**self.trim())
        if a == "disk-clean":
            if d.get("approved") is not True: raise ValueError("Explicit approval required")
            return self.clean_job(list(d.get("categories") or []), d.get("logs") is True, d.get("trim") is not False, d.get("reclaim") is True)
        raise ValueError("Unknown disk action")


def _bytes(s):
    m = re.match(r"([\d.]+)\s*([KMGT]?B)", str(s or ""), re.I)
    return float(m.group(1)) * {"b": 1, "kb": 1e3, "mb": 1e6, "gb": 1e9, "tb": 1e12}[m.group(2).lower()] if m else 0
