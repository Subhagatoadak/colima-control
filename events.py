"""Docker event watcher: OOM kills, crashes and health changes -> activity feed, macOS notifications, opt-in auto-heal."""
import json, platform, subprocess, threading, time
from collections import deque

WATCH = ["oom", "die", "health_status", "restart", "start"]
DEFAULTS = {"notify": True, "auto_heal": False}
HEAL_COOLDOWN = 300       # seconds between restarts of the same container
HEAL_PER_HOUR = 3         # never restart one container more than this per hour


class Events:
    def __init__(self, adv):
        self.a, self.c = adv, adv.c
        self.settings = {**DEFAULTS, **adv.load("events.json", {})}
        self.feed = deque(maxlen=300)
        self.heals = {}           # name -> [monotonic times]
        self.connected = False
        self.proc = None

    # ---- parsing ---------------------------------------------------------------------------
    @staticmethod
    def parse(line):
        """Docker event JSON -> feed entry, or None for events we ignore."""
        try: e = json.loads(line)
        except ValueError: return None
        if e.get("Type") != "container": return None
        action = e.get("Action") or e.get("status") or ""
        attrs = (e.get("Actor") or {}).get("Attributes") or {}
        name = attrs.get("name") or (e.get("id") or "")[:12]
        t = time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(e.get("time") or time.time()))
        if action == "oom":
            return {"time": t, "container": name, "kind": "oom", "level": "bad", "message": "Killed: out of memory"}
        if action == "die":
            code = attrs.get("exitCode", "?")
            if code == "0": return {"time": t, "container": name, "kind": "exit", "level": "off", "message": "Exited normally (0)"}
            hint = {"137": "SIGKILL: OOM, docker kill, or stop timeout", "143": "SIGTERM: stopped", "1": "application error",
                    "126": "entrypoint not executable", "127": "entrypoint not found"}.get(code, "application error")
            return {"time": t, "container": name, "kind": "crash" if code not in ("143",) else "exit",
                    "level": "warn" if code in ("137", "143") else "bad", "message": f"Exited with code {code} ({hint})"}
        if action.startswith("health_status"):
            state = action.split(":", 1)[-1].strip()
            return {"time": t, "container": name, "kind": "health", "level": "bad" if state == "unhealthy" else "good" if state == "healthy" else "warn", "message": "Health: " + state}
        if action == "restart":
            return {"time": t, "container": name, "kind": "restart", "level": "warn", "message": "Restarted"}
        if action == "start":
            return {"time": t, "container": name, "kind": "start", "level": "good", "message": "Started"}
        return None

    # ---- reactions -------------------------------------------------------------------------
    def notify(self, title, message):
        if not self.settings["notify"] or platform.system() != "Darwin": return
        # Text goes in as argv, never spliced into AppleScript source.
        script = ["-e", "on run argv", "-e", "display notification (item 2 of argv) with title (item 1 of argv)", "-e", "end run"]
        try: subprocess.run(["osascript", *script, title[:120], message[:240]], capture_output=True, timeout=10)
        except (OSError, subprocess.TimeoutExpired): pass

    def heal_allowed(self, name, now=None):
        now = time.monotonic() if now is None else now
        recent = [t for t in self.heals.get(name, []) if now - t < 3600]
        self.heals[name] = recent
        return len(recent) < HEAL_PER_HOUR and (not recent or now - recent[-1] >= HEAL_COOLDOWN)

    def handle(self, entry):
        self.feed.appendleft(entry)
        name = entry["container"]
        if entry["kind"] == "oom":
            self.a.log(f"OOM kill: {name}")
            self.notify("Container killed: out of memory", f"{name} ran out of memory. Open Memory to troubleshoot.")
        elif entry["kind"] == "crash":
            self.a.log(f"{name}: {entry['message']}")
        elif entry["kind"] == "health" and entry["level"] == "bad":
            self.a.log(f"Unhealthy: {name}")
            healed = False
            if self.settings["auto_heal"] and self.heal_allowed(name):
                try:
                    r = self.c.run(self.c.DOCKER + ["restart", self.c.identifier(name)], 120)
                    healed = r["ok"]
                except ValueError: healed = False
                if healed:
                    self.heals.setdefault(name, []).append(time.monotonic())
                    self.feed.appendleft({**entry, "kind": "heal", "level": "warn", "message": "Auto-heal: restarted after failing health check"})
                    self.a.log(f"Auto-heal restarted {name}")
            self.notify("Container unhealthy", f"{name} failed its health check" + (" and was restarted." if healed else "."))

    # ---- background stream -----------------------------------------------------------------
    def run_forever(self):
        args = self.c.DOCKER + ["events", "--format", "{{json .}}", "--filter", "type=container"] + sum((["--filter", "event=" + e] for e in WATCH), [])
        while True:
            try:
                self.proc = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, env=self.c.ENV)
                self.connected = True
                for line in self.proc.stdout:
                    entry = self.parse(line)
                    if entry:
                        try: self.handle(entry)
                        except Exception as e: self.a.log("Event handling error: " + str(e)[:150])
                self.proc.wait()
            except OSError: pass
            self.connected = False
            time.sleep(15)  # engine stopped or restarting; reconnect

    def start(self):
        threading.Thread(target=self.run_forever, daemon=True).start()

    # ---- API -------------------------------------------------------------------------------
    def action(self, d):
        a = d["action"]
        if a == "events-list":
            return self.a.result(feed=list(self.feed), settings=self.settings, connected=self.connected)
        if a == "events-settings":
            for k in DEFAULTS:
                if k in d: self.settings[k] = d[k] is True
            self.a.save("events.json", self.settings)
            return self.a.result("Activity settings saved.")
        if a == "events-clear":
            self.feed.clear(); return self.a.result("Activity cleared.")
        if a == "events-test-notification":
            was = self.settings["notify"]; self.settings["notify"] = True
            try: self.notify("Colima Control", "Notifications are working.")
            finally: self.settings["notify"] = was
            return self.a.result("Test notification sent. If nothing appeared, allow notifications for Script Editor/osascript in System Settings → Notifications.")
        raise ValueError("Unknown activity action")
