"""Storage tiers: keep the Docker VM on the internal SSD and use external drives for big, non-critical data.

- Connect a drive to Docker: adds it to Colima's virtiofs mounts (requires a VM restart).
- External volumes: named Docker volumes whose data lives in <drive>/Colima/volumes/<name>.
- Backups: volume backups can be written to <drive>/Colima/backups.
- Safe disconnect: stop Colima, then eject. Starting Docker is blocked while a connected drive is missing.
- Docker's disk on a drive: the VM's data disk (images, containers, volumes, build cache) can live on an APFS drive.
- Protection: Finder ejects are refused until Docker has stopped cleanly; if a drive is pulled anyway, what was
  running is remembered on the Mac, the VM is stopped, and when the drive returns the filesystem is checked and
  everything is started again.
"""
import json, os, plistlib, re, shutil, subprocess, sys, threading, time
from pathlib import Path
from diskguard import DiskGuard

DISKMOVE = str(Path(__file__).resolve().parent / "diskmove.py")
# Run inside the VM after an unsafe removal: stop Docker, unmount the data disk, repair it, mount it back, start Docker.
FSCK = r"""
set -u
DEV=$(findmnt -n -o SOURCE --target /var/lib/docker 2>/dev/null | sed 's/\[.*//')
ROOTDEV=$(findmnt -n -o SOURCE / | sed 's/\[.*//')
[ -n "$DEV" ] && [ "$DEV" != "$ROOTDEV" ] || { echo "Docker's data is not on a separate disk; nothing to check"; exit 0; }
BASE=$(findmnt -rn -o TARGET,FSROOT -S "$DEV" | awk '$2=="/"{print $1; exit}')
[ -n "$BASE" ] || { echo "Could not find where $DEV is mounted"; exit 1; }
echo "Checking $DEV (mounted at $BASE)"
systemctl stop docker.socket docker.service containerd.service 2>/dev/null
sync
MAP=$(findmnt -rn -o TARGET,FSROOT -S "$DEV" | awk -v b="$BASE" '$1!=b')
ok=1
for t in $(echo "$MAP" | awk '{print $1}' | sort -r); do umount "$t" || ok=0; done
[ $ok = 1 ] && { umount "$BASE" || ok=0; }
rc=0
if [ $ok = 1 ]; then e2fsck -fy "$DEV"; rc=$?; else echo "Disk busy; skipped the full check (the journal was replayed on mount)"; fi
mountpoint -q "$BASE" || mount "$DEV" "$BASE"
echo "$MAP" | while read t r; do [ -n "$t" ] && { mountpoint -q "$t" || mount --bind "$BASE$r" "$t"; }; done
systemctl start containerd.service docker.service
case $rc in 0) echo "Filesystem clean";; 1) echo "Filesystem repaired";; 2|3) echo "Filesystem repaired; a restart is recommended";; *) echo "e2fsck could not repair everything (exit $rc)"; exit 1;; esac
"""
# After the disk file grows: repair any stale error flag (ext4 refuses to grow otherwise), then grow online.
GROW = FSCK.replace('systemctl start containerd.service docker.service', 'resize2fs "$DEV" && df -h /var/lib/docker | tail -1\nsystemctl start containerd.service docker.service')

# Less unwritten data in memory at any moment: flush after 3 s instead of 30 s.
TUNE = "sysctl -qw vm.dirty_expire_centisecs=300 vm.dirty_writeback_centisecs=100"

VOL_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,127}")
DB_HINT = re.compile(r"postgres|pg|mysql|maria|mongo|redis|sql|db|database|elastic|kafka|clickhouse", re.I)


class Storage:
    def __init__(self, adv):
        self.a, self.c = adv, adv.c
        self.settings = {"backup_dir": None, "auto_resume": True, "resume": None, "last_running": [], **adv.load("storage.json", {})}
        self.warned = set()
        self.present, self.ejecting, self.resuming, self.tuned, self.low_warned = {}, {}, False, None, 0
        self.resume_lock = threading.Lock()
        self.guard = DiskGuard(self.approve_unmount, adv.log)

    def save(self): self.a.save("storage.json", self.settings)

    # ---- Docker's disk (engine) ----------------------------------------------------------------
    def instance(self): return "colima" if self.c.PROFILE == "default" else "colima-" + self.c.PROFILE
    def lima(self): return self.config_file().parent.parent / "_lima"
    def engine_dir(self): return self.lima() / "_disks" / self.instance()

    def engine(self):
        d = self.engine_dir()
        info = {"location": "internal", "path": str(d), "drive": None, "online": d.is_dir(),
                "leftover": Path(str(d) + ".internal-old").exists()}
        if d.is_symlink():
            target = os.readlink(d); m = re.match(r"(/Volumes/[^/]+)/", target)
            info.update(location="external", path=target, drive=m.group(1) if m else None, online=os.path.isdir(target))
        disk = d / "datadisk"
        try:
            st = disk.stat(); info.update(allocated=st.st_blocks * 512, size=st.st_size)
        except OSError: pass
        return info

    def engine_drive(self):
        e = self.engine()
        return e["drive"] if e["location"] == "external" else None

    def vm_running(self):
        """Fast check (no subprocess) used by the eject guard: is the VM process alive?"""
        for f in ("vz.pid", "qemu.pid"):
            try: pid = int((self.lima() / self.instance() / f).read_text().strip())
            except (OSError, ValueError): continue
            try: os.kill(pid, 0); return pid
            except ProcessLookupError: continue
            except PermissionError: return pid
        return None

    def watched(self):
        out = {m for m in self.effective_mounts() if m.startswith("/Volumes/")}
        if self.engine_drive(): out.add(self.engine_drive())
        return out

    def move_engine(self, path, disk_gib=None):
        p, info = self.drive_path(path)
        if info["fs_type"] not in ("apfs", "hfs"):
            raise ValueError(f"{info['name']} is {info['fs']}. Docker's disk needs an APFS (or Mac OS Extended) drive; ExFAT cannot hold it safely. Reformat it in Disk Utility, or keep using it for datasets and backups.")
        e = self.engine()
        if e["location"] == "external": raise ValueError("Docker's disk is already on " + Path(e["drive"] or e["path"]).name)
        if e["leftover"]: raise ValueError("A previous move did not finish. Undo it first.")
        if (e.get("allocated") or 0) + (2 << 30) > info["free"]: raise ValueError(f"{info['name']} needs at least {((e.get('allocated') or 0) >> 30) + 2} GB free")
        start = self.c.COLIMA + ["start"]
        if disk_gib:
            disk_gib = int(disk_gib); cur = (e.get("size") or 0) >> 30
            if not (cur <= disk_gib <= 2000): raise ValueError(f"Choose a disk size between {cur} and 2000 GB (it can grow, not shrink)")
            if disk_gib > cur: start += ["--disk", str(disk_gib)]
        dst = Path(p) / "Colima" / "engine" / self.instance()
        self.settings["engine_uuid"] = self.drive_uuid(p); self.save()
        self.ejecting.pop(p, None)
        self.a.log(f"Moving Docker's disk to {info['name']}")
        return self.a.job([{"args": self.c.COLIMA + ["stop"], "cwd": "/"},
                           {"args": [sys.executable, DISKMOVE, "out", str(self.engine_dir()), str(dst)], "cwd": "/"},
                           {"args": start, "cwd": "/"}]
                          + ([{"args": self.c.COLIMA + ["ssh", "--", "sudo", "sh", "-s"], "input": GROW, "cwd": "/"}] if "--disk" in start else [])
                          + [{"args": self.c.DOCKER + ["info", "--format", "Docker {{.ServerVersion}} is running from the drive"], "cwd": "/"},
                           {"args": [sys.executable, DISKMOVE, "finish", str(self.engine_dir())], "cwd": "/"}], 7200)

    def move_engine_back(self):
        e = self.engine()
        if e["location"] != "external": raise ValueError("Docker's disk is already on the internal SSD")
        if not e["online"]: raise ValueError("Plug the drive in first; the disk is on it")
        self.a.log("Moving Docker's disk back to the internal SSD")
        return self.a.job([{"args": self.c.COLIMA + ["stop"], "cwd": "/"},
                           {"args": [sys.executable, DISKMOVE, "back", str(self.engine_dir()), e["path"]], "cwd": "/"},
                           {"args": self.c.COLIMA + ["start"], "cwd": "/"},
                           {"args": self.c.DOCKER + ["info", "--format", "Docker {{.ServerVersion}} is running from the internal SSD"], "cwd": "/"},
                           {"args": [sys.executable, DISKMOVE, "drop", e["path"]], "cwd": "/"}], 7200)

    def undo_move(self):
        if not self.engine()["leftover"]: raise ValueError("Nothing to undo")
        self.a.log("Undoing the unfinished disk move")
        return self.a.job([{"args": self.c.COLIMA + ["stop", "--force"], "cwd": "/", "optional": True},
                           {"args": [sys.executable, DISKMOVE, "undo", str(self.engine_dir())], "cwd": "/"},
                           {"args": self.c.COLIMA + ["start"], "cwd": "/"}], 900)

    def drive_uuid(self, path):
        try:
            r = subprocess.run(["diskutil", "info", "-plist", path], capture_output=True, timeout=15)
            return plistlib.loads(r.stdout).get("VolumeUUID") if r.returncode == 0 else None
        except (OSError, subprocess.TimeoutExpired, plistlib.InvalidFileException): return None

    # ---- protection: eject guard, unplug watcher, resume ---------------------------------------
    def approve_unmount(self, path):
        """DiskArbitration asks before a normal eject. Refuse while Docker uses the drive, and stop Docker for the user."""
        if path not in self.watched() or not self.vm_running(): return None
        if time.monotonic() - self.ejecting.get(path, -1e9) > 600:
            self.ejecting[path] = time.monotonic()
            threading.Thread(target=self.eject_for_user, args=(path,), daemon=True).start()
        return "Colima Control is stopping Docker first so nothing is corrupted. The drive will eject by itself in a few seconds."

    def eject_for_user(self, path):
        self.a.log(f"Eject of {Path(path).name} requested: stopping Docker first")
        self.a.events_watch.notify("Stopping Docker before ejecting", f"{Path(path).name} will eject by itself once Docker has stopped (about 10 seconds).")
        try: self.safe_eject(path)
        except Exception as e: self.a.log(f"Safe eject failed: {e}")

    def remember_running(self):
        r = self.c.run(self.c.DOCKER + ["ps", "--format", "{{.Names}}"], 15)
        if r["ok"]:
            names = sorted(n for n in r["output"].split() if VOL_NAME.fullmatch(n))
            if names != self.settings["last_running"]: self.settings["last_running"] = names; self.save()

    def on_gone(self, drive):
        # Gone while the VM still runs = unsafe, even if a (forced) eject went through our guard first.
        if not self.vm_running(): return
        name = Path(drive).name
        engine = drive == self.engine_drive()
        if engine:
            held = list(self.settings["last_running"])
            self.settings["resume"] = {"drive": drive, "name": name, "containers": held, "engine": True, "time": time.strftime("%Y-%m-%d %H:%M:%S")}
            self.save()
            self.a.log(f"{name} was unplugged while Docker was running from it: stopping the VM to protect the disk; will resume {len(held)} container(s) when it is back")
            self.a.events_watch.notify("Docker drive unplugged", f"Docker was stopped to protect {name}. Plug it back in and Colima Control will check the disk and restart {len(held)} container(s).")
            self.c.run(self.c.COLIMA + ["stop", "--force"], 120, cwd="/")
        else:
            users = self.users_of(drive)
            self.settings["resume"] = {"drive": drive, "name": name, "containers": users, "engine": False, "time": time.strftime("%Y-%m-%d %H:%M:%S")}
            self.save()
            for u in users: self.c.run(self.c.DOCKER + ["stop", "-t", "5", u], 30)
            self.a.log(f"{name} was unplugged: stopped {len(users)} container(s) that use it")
            self.a.events_watch.notify("Storage drive unplugged", f"{len(users)} container(s) using {name} were stopped. Plug it back in and they restart automatically.")

    def resume(self):
        r = self.settings.get("resume")
        if not r: return None
        if not os.path.ismount(r["drive"]): raise ValueError(f"Plug {r['name']} back in first")
        with self.resume_lock:
            if self.resuming: return None
            self.resuming = True
        steps = [{"args": self.c.COLIMA + ["stop", "--force"], "cwd": "/", "optional": True},  # also refreshes the VM's view of the drive
                 {"args": self.c.COLIMA + ["start"], "cwd": "/"}]
        if r.get("engine"):
            steps.append({"args": self.c.COLIMA + ["ssh", "--", "sudo", "sh", "-s"], "input": FSCK, "cwd": "/"})
        steps += [{"args": self.c.DOCKER + ["start", n], "cwd": "/", "optional": True} for n in r.get("containers") or [] if VOL_NAME.fullmatch(n)]
        self.a.log(f"{r['name']} is back: restarting Docker" + (", checking the disk" if r.get("engine") else "") + f" and {len(r.get('containers') or [])} container(s)")
        self.settings["resume"] = None; self.save()
        res = self.a.job(steps, 1800)
        def done():
            j = self.a.jobs.get(res.get("job"))
            while j and j["status"] == "running": time.sleep(2)
            self.resuming = False
            ok = j and j["status"] == "success"
            self.a.events_watch.notify("Docker is back" if ok else "Docker did not come back cleanly", f"{r['name']} is connected again." if ok else "Open Colima Control → Activity to see what happened.")
        threading.Thread(target=done, daemon=True).start()
        return res

    def watch_once(self):
        for d in self.watched():
            now = os.path.ismount(d); before = self.present.get(d, now); self.present[d] = now
            if before and not now:
                try: self.on_gone(d)
                except Exception as e: self.a.log(f"Unplug handling failed: {e}")
            if now and not before:
                self.ejecting.pop(d, None)
                r = self.settings.get("resume")
                if r and r["drive"] == d and self.settings.get("auto_resume"):
                    time.sleep(3)  # let macOS finish mounting
                    try: self.resume()
                    except Exception as e: self.a.log(f"Resume failed: {e}")

    def watch_forever(self):
        self.guard.start()
        while True:
            time.sleep(1)
            try: self.watch_once()
            except Exception as e: self.a.log(f"Drive watcher error: {str(e)[:200]}")

    # ---- Colima config -----------------------------------------------------------------------
    def config_file(self):
        home = Path(os.environ.get("COLIMA_HOME", Path.home() / ".colima"))
        return home / self.c.PROFILE / "colima.yaml"

    def mounts(self):
        """Mount locations from colima.yaml. An empty list means Colima's default (your home folder)."""
        try: lines = self.config_file().read_text().splitlines()
        except FileNotFoundError: return []
        out, inside = [], False
        for line in lines:
            if re.match(r"^mounts:\s*\[\s*\]\s*$", line): return []
            if line.startswith("mounts:"): inside = True; continue
            if inside:
                if line and not line[0].isspace() and not line.startswith("-"): break
                m = re.match(r"^\s*-?\s*location:\s*(.+?)\s*$", line)
                if m: out.append(m.group(1).strip("'\""))
        return out

    def effective_mounts(self):
        return self.mounts() or [str(Path.home())]

    # ---- drives ------------------------------------------------------------------------------
    def drive_info(self, path):
        r = subprocess.run(["diskutil", "info", "-plist", path], capture_output=True, timeout=15)
        if r.returncode: return None
        d = plistlib.loads(r.stdout)
        fs = (d.get("FilesystemType") or "").lower()
        return {"path": path, "name": d.get("VolumeName") or Path(path).name, "fs": d.get("FilesystemName") or fs, "fs_type": fs,
                "internal": bool(d.get("Internal")), "ssd": d.get("SolidState"), "bus": d.get("BusProtocol"),
                "free": d.get("APFSContainerFree") or d.get("FreeSpace") or 0, "total": d.get("TotalSize") or 0,
                "writable": bool(d.get("WritableVolume")), "ejectable": bool(d.get("Ejectable"))}

    def drives(self):
        mounts = self.effective_mounts(); out = []
        for p in sorted(Path("/Volumes").iterdir()) if Path("/Volumes").is_dir() else []:
            if p.is_symlink() or not p.is_dir() or not os.path.ismount(p): continue
            try: info = self.drive_info(str(p))
            except (OSError, subprocess.TimeoutExpired, plistlib.InvalidFileException): info = None
            if not info or info["internal"]: continue
            info["connected"] = str(p) in mounts
            out.append(info)
        # drives Docker expects but that are unplugged
        for m in mounts:
            if m.startswith("/Volumes/") and not any(d["path"] == m for d in out):
                out.append({"path": m, "name": Path(m).name, "missing": True, "connected": True})
        return out

    def drive_path(self, path):
        p = str(path or "")
        if not re.fullmatch(r"/Volumes/[^/\0]{1,255}", p) or not os.path.ismount(p): raise ValueError("Choose a connected external drive")
        info = self.drive_info(p)
        if not info or info["internal"] or not info["writable"]: raise ValueError("That drive is not writable")
        return p, info

    def missing(self):
        return [m for m in self.effective_mounts() if m.startswith("/Volumes/") and not os.path.ismount(m)]

    def ensure_ready(self):
        """Called before starting Docker: never start with a drive Docker depends on unplugged."""
        e = self.engine()
        if e["location"] == "external" and not e["online"]:
            raise ValueError(f'Docker\'s disk is on "{Path(e["drive"] or e["path"]).name}", which is not connected. Plug it in, then start Docker.')
        gone = self.missing()
        if gone:
            names = ", ".join(Path(g).name for g in gone)
            raise ValueError(f'"{names}" is not connected. Plug it in, or remove it in Settings → Storage to start without it.')

    def restart_with(self, mounts, title):
        """Job: stop Colima and start it with an explicit mount list (Colima saves it in colima.yaml)."""
        args = self.c.COLIMA + ["start"]
        for m in mounts: args += ["--mount", m + ":w"]
        self.a.log(title)
        return self.a.job([{"args": self.c.COLIMA + ["stop"], "cwd": "/"}, {"args": args, "cwd": "/"}], 900)

    def connect(self, path):
        p, info = self.drive_path(path)
        for sub in ("volumes", "backups", "datasets", "models"): os.makedirs(Path(p) / "Colima" / sub, exist_ok=True)
        current = self.effective_mounts()
        if p in current: return self.a.result(f"{info['name']} is already available to Docker")
        return self.restart_with(current + [p], f"Connecting {info['name']} to Docker")

    def disconnect(self, path):
        current = self.effective_mounts()
        if path not in current: raise ValueError("That drive is not connected to Docker")
        rest = [m for m in current if m != path] or [str(Path.home())]
        return self.restart_with(rest, f"Removing {Path(path).name} from Docker storage")

    def safe_eject(self, path):
        """Stop Docker completely, then eject. Ejecting while the VM has it mounted risks corruption."""
        p = str(path or "")
        if not re.fullmatch(r"/Volumes/[^/\0]{1,255}", p): raise ValueError("Unknown drive")
        self.ejecting[p] = time.monotonic()
        steps = [{"args": self.c.COLIMA + ["stop"], "cwd": "/"}]
        if os.path.ismount(p): steps.append({"args": ["diskutil", "eject", p], "cwd": "/"})
        self.a.log(f"Safely disconnecting {Path(p).name}: stopping Docker, then ejecting")
        return self.a.job(steps, 300)

    # ---- external volumes --------------------------------------------------------------------
    def volume_devices(self):
        r = self.c.rows(["volume", "ls"])
        names = [v["Name"] for v in r.get("rows") or [] if VOL_NAME.fullmatch(v.get("Name", ""))]
        if not names: return {}
        i = self.c.run(self.c.DOCKER + ["volume", "inspect"] + names)
        try: data = json.loads(i["output"]) if i["ok"] else []
        except ValueError: data = []
        return {v["Name"]: (v.get("Options") or {}).get("device") for v in data}

    def create_volume(self, name, path):
        if not isinstance(name, str) or not VOL_NAME.fullmatch(name): raise ValueError("Use letters, numbers, dot, dash or underscore for the volume name")
        if not path:  # internal SSD: an ordinary Docker volume inside the VM disk
            r = self.c.run(self.c.DOCKER + ["volume", "create", name])
            if not r["ok"]: raise ValueError(r.get("error") or "Could not create the volume")
            return self.a.result(f"Created {name} on the internal SSD. Use it with -v {name}:/data.")
        p, info = self.drive_path(path)
        if p not in self.effective_mounts(): raise ValueError(f"Connect {info['name']} to Docker first (Settings → Storage)")
        if self.c.run(self.c.DOCKER + ["volume", "inspect", name])["ok"]: raise ValueError("A volume with that name already exists")
        folder = Path(p) / "Colima" / "volumes" / name
        folder.mkdir(parents=True, exist_ok=True)
        r = self.c.run(self.c.DOCKER + ["volume", "create", "--driver", "local", "--opt", "type=none", "--opt", "o=bind", "--opt", f"device={folder}",
                                       "--label", "colima-control.location=external", "--label", f"colima-control.drive={info['name']}", name])
        if not r["ok"]: raise ValueError(r.get("error") or "Could not create the volume")
        self.a.log(f"Created external volume {name} on {info['name']}")
        warn = " Tip: databases are faster and safer on the internal SSD." if DB_HINT.search(name) else ""
        return self.a.result(f"Created {name} on {info['name']}. Use it with -v {name}:/data.{warn}", folder=str(folder))

    def users_of(self, path):
        """Running containers that use files on this drive (bind mounts or external volumes)."""
        devices = {k: v for k, v in self.volume_devices().items() if v and v.startswith(path + "/")}
        ids = self.c.run(self.c.DOCKER + ["ps", "-q"])
        ids = ids["output"].split() if ids["ok"] else []
        if not ids: return []
        r = self.c.run(self.c.DOCKER + ["inspect"] + [self.c.identifier(i) for i in ids])
        try: data = json.loads(r["output"]) if r["ok"] else []
        except ValueError: data = []
        out = []
        for c in data:
            for m in c.get("Mounts") or []:
                if (m.get("Type") == "bind" and str(m.get("Source", "")).startswith(path + "/")) or (m.get("Type") == "volume" and m.get("Name") in devices):
                    out.append(c.get("Name", "").lstrip("/")); break
        return out

    # ---- backups -----------------------------------------------------------------------------
    def backup_dir(self):
        d = self.settings.get("backup_dir")
        return Path(d) if d else self.a.root

    def set_backup_dir(self, path):
        if not path:
            self.settings["backup_dir"] = None
        else:
            p, info = self.drive_path(path)
            d = Path(p) / "Colima" / "backups"; d.mkdir(parents=True, exist_ok=True)
            self.settings["backup_dir"] = str(d)
        self.a.save("storage.json", self.settings)
        return self.a.result("New backups go to " + (self.settings["backup_dir"] or "this Mac"))

    # ---- background check --------------------------------------------------------------------
    def tick(self):
        """Every 30 s: remember what runs, tune write-back for drive-backed disks, warn when the drive fills, resume if due."""
        pid = self.vm_running()
        r = self.settings.get("resume")
        if r and self.settings.get("auto_resume") and not self.resuming and os.path.ismount(r["drive"]) and not pid:
            self.resume(); return
        if not pid or r: return
        if self.watched(): self.remember_running()
        drive = self.engine_drive()
        if drive and os.path.ismount(drive):
            if self.tuned != pid and self.a.guard.ssh(TUNE, timeout=20)["ok"]: self.tuned = pid
            free = shutil.disk_usage(drive).free
            if free < (10 << 30) and time.time() - self.low_warned > 86400:
                self.low_warned = time.time()
                self.a.events_watch.notify("Docker drive almost full", f"{Path(drive).name} has {free >> 30} GB left. Clean up in Colima Control → Disk.")

    # ---- API ---------------------------------------------------------------------------------
    def status(self):
        devices = self.volume_devices()
        return self.a.result(drives=self.drives(), mounts=self.effective_mounts(), backup_dir=self.settings.get("backup_dir"),
                             volumes={k: v for k, v in devices.items() if v}, internal=self.a.disk.mac(), engine=self.engine(),
                             resume=self.settings.get("resume"), auto_resume=self.settings.get("auto_resume"), guard=self.guard.running)

    def action(self, d):
        a = d["action"]
        if a == "storage-status": return self.status()
        if a == "storage-connect": return self.connect(d.get("path"))
        if a == "storage-disconnect": return self.disconnect(d.get("path"))
        if a == "storage-eject": return self.safe_eject(d.get("path"))
        if a == "storage-users": return self.a.result(users=self.users_of(str(d.get("path") or "")))
        if a == "storage-volume-create": return self.create_volume(d.get("name"), d.get("path"))
        if a == "storage-backup-dir": return self.set_backup_dir(d.get("path"))
        if a == "storage-move-engine": return self.move_engine(d.get("path"), d.get("disk"))
        if a == "storage-move-back": return self.move_engine_back()
        if a == "storage-undo-move": return self.undo_move()
        if a == "storage-resume": return self.resume() or self.a.result("Already resuming")
        if a == "storage-forget-resume": self.settings["resume"] = None; self.save(); return self.a.result("OK")
        if a == "storage-auto-resume": self.settings["auto_resume"] = bool(d.get("on")); self.save(); return self.a.result("Saved")
        raise ValueError("Unknown storage action")
