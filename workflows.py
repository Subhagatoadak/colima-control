"""Workflow builder: named, ordered build/deploy pipelines made of fixed step types.

No step runs a host shell. Each step type maps to a fixed argument list built from validated fields; the
only free-form command (the "test" step) runs inside a throwaway container, split with shlex, never a shell.
Runs reuse the dashboard's job records, so the Jobs page and live output work unchanged.
"""
import http.client, os, re, shlex, subprocess, threading, time, uuid
from collections import deque
from pathlib import Path

STEPS = {
    "git-pull":   {"label": "Git pull", "fields": ["path"]},
    "build":      {"label": "Build image", "fields": ["path", "tag", "dockerfile", "build_args", "no_cache", "platform"]},
    "test":       {"label": "Run tests in a container", "fields": ["image", "command", "mount_project", "path"]},
    "tag":        {"label": "Tag image", "fields": ["source", "tag"]},
    "push":       {"label": "Push image", "fields": ["tag"]},
    "compose-up": {"label": "Compose up", "fields": ["path", "build", "pull"]},
    "compose-down": {"label": "Compose down", "fields": ["path"]},
    "replace":    {"label": "Replace running container", "fields": ["image", "name", "port"]},
    "wait-http":  {"label": "Wait for HTTP health", "fields": ["port", "url_path", "timeout"]},
    "prune-cache": {"label": "Prune build cache", "fields": []},
    "reclaim":    {"label": "Free VM memory", "fields": []},
}
TEMPLATES = {
    "dockerfile": {"name": "build-and-run", "description": "Pull code, build the image, replace the running container and wait until it answers.",
                   "steps": [{"type": "git-pull", "path": ""}, {"type": "build", "path": "", "tag": "my-app:latest"},
                             {"type": "replace", "image": "my-app:latest", "name": "my-app", "port": "8080:80"},
                             {"type": "wait-http", "port": "8080", "url_path": "/", "timeout": "60"}]},
    "compose": {"name": "compose-deploy", "description": "Pull code, rebuild and restart a Compose project, then health-check it.",
                "steps": [{"type": "git-pull", "path": ""}, {"type": "compose-up", "path": "", "build": True, "pull": True},
                          {"type": "wait-http", "port": "8000", "url_path": "/health", "timeout": "90"}]},
    "ci": {"name": "build-test-push", "description": "Build the image, run the test suite inside it, then tag and push it to a registry.",
           "steps": [{"type": "build", "path": "", "tag": "my-app:candidate", "no_cache": False},
                     {"type": "test", "image": "my-app:candidate", "command": "npm test", "mount_project": False},
                     {"type": "tag", "source": "my-app:candidate", "tag": "registry.example.com/my-app:latest"},
                     {"type": "push", "tag": "registry.example.com/my-app:latest"}]},
}
SKIP_DIRS = {".git", "node_modules", ".venv", "venv", "__pycache__", "dist", "build", "target", ".next", ".cache"}
WATCH_FILE_CAP = 5000
WATCH_EVERY = 10


class Workflows:
    def __init__(self, adv):
        self.a, self.c = adv, adv.c
        self.items = adv.load("workflows.json", {})
        self.history = deque(adv.load("workflow-history.json", []), maxlen=50)
        self.signatures = {}
        self.lock = threading.RLock()

    # ---- validation ------------------------------------------------------------------------
    def wf_name(self, n):
        if not isinstance(n, str) or not re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,62}", n): raise ValueError("Workflow names use lowercase letters, numbers, - and _")
        return n

    def step(self, s, i):
        if not isinstance(s, dict) or s.get("type") not in STEPS: raise ValueError(f"Step {i}: unknown step type")
        t = s["type"]; out = {"type": t, "continue_on_error": s.get("continue_on_error") is True}
        where = f"Step {i} ({STEPS[t]['label']})"
        try:
            if "path" in STEPS[t]["fields"] and (t != "test" or s.get("mount_project")):
                out["path"] = self.c.project(s.get("path") or "")
                if t == "git-pull" and not (Path(out["path"]) / ".git").exists(): raise ValueError("folder is not a git repository")
            for f in ("tag", "image", "source", "name"):
                if f in STEPS[t]["fields"]: out[f] = self.c.identifier(str(s.get(f) or ""))
            if t == "build":
                df = str(s.get("dockerfile") or "").strip()
                if df:
                    p = (Path(out["path"]) / df).resolve()
                    if Path(out["path"]) not in p.parents or not p.is_file(): raise ValueError("Dockerfile must be a file inside the project")
                    out["dockerfile"] = df
                args = []
                for line in str(s.get("build_args") or "").splitlines():
                    line = line.strip()
                    if not line: continue
                    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]{0,63}=[^\n\r]{0,500}", line): raise ValueError("build args are KEY=value lines")
                    args.append(line)
                out["build_args"] = "\n".join(args)
                out["no_cache"] = s.get("no_cache") is True
                plat = str(s.get("platform") or "").strip()
                if plat and not re.fullmatch(r"linux/(amd64|arm64|arm/v7)", plat): raise ValueError("platform must be linux/amd64, linux/arm64 or linux/arm/v7")
                out["platform"] = plat
            if t == "test":
                cmd = shlex.split(str(s.get("command") or ""))
                if not cmd or len(cmd) > 50 or any(len(x) > 1000 for x in cmd): raise ValueError("enter the test command, e.g. npm test")
                out["command"] = str(s["command"]); out["mount_project"] = s.get("mount_project") is True
            if t in ("compose-up",): out["build"] = s.get("build") is not False; out["pull"] = s.get("pull") is True
            if t == "replace":
                port = str(s.get("port") or "").strip()
                if port and (not re.fullmatch(r"[0-9]{1,5}:[0-9]{1,5}", port) or any(not 1 <= int(x) <= 65535 for x in port.split(":"))): raise ValueError("port is HOST:CONTAINER")
                out["port"] = port
            if t == "wait-http":
                out["port"] = str(int(s.get("port"))); out["timeout"] = str(min(max(int(s.get("timeout") or 60), 5), 900))
                path = str(s.get("url_path") or "/")
                if not path.startswith("/") or len(path) > 300 or any(ord(ch) < 33 for ch in path): raise ValueError("path must start with /")
                out["url_path"] = path
        except (ValueError, TypeError) as e:
            raise ValueError(f"{where}: {e}")
        return out

    def validate(self, d):
        steps = d.get("steps")
        if not isinstance(steps, list) or not 1 <= len(steps) <= 30: raise ValueError("A workflow needs 1–30 steps")
        return {"name": self.wf_name(d.get("name")), "description": str(d.get("description") or "")[:300],
                "steps": [self.step(s, i + 1) for i, s in enumerate(steps)], "watch": d.get("watch") is True}

    # ---- step -> operations ------------------------------------------------------------------
    def ops(self, s):
        D = self.c.DOCKER; t = s["type"]
        if t == "git-pull": return [("cmd", ["git", "-C", s["path"], "pull", "--ff-only"], False)]
        if t == "build":
            args = D + ["build", "-t", s["tag"]]
            if s.get("dockerfile"): args += ["-f", str(Path(s["path"]) / s["dockerfile"])]
            for b in filter(None, s.get("build_args", "").splitlines()): args += ["--build-arg", b]
            if s.get("no_cache"): args.append("--no-cache")
            if s.get("platform"): args += ["--platform", s["platform"]]
            return [("cmd", args + [s["path"]], False)]
        if t == "test":
            args = D + ["run", "--rm", "--network", "bridge"]
            if s.get("mount_project"): args += ["-v", s["path"] + ":/workspace", "-w", "/workspace"]
            return [("cmd", args + [s["image"]] + shlex.split(s["command"]), False)]
        if t == "tag": return [("cmd", D + ["tag", s["source"], s["tag"]], False)]
        if t == "push": return [("cmd", D + ["push", s["tag"]], False)]
        if t == "compose-up":
            base = D + ["compose", "--project-directory", s["path"]]
            pre = [("cmd", base + ["pull", "--ignore-buildable"], False)] if s.get("pull") else []
            return pre + [("cmd", base + ["up", "-d"] + (["--build"] if s.get("build") else []), False)]
        if t == "compose-down": return [("cmd", D + ["compose", "--project-directory", s["path"], "down"], False)]
        if t == "replace":
            run = D + ["run", "-d", "--name", s["name"]] + (["-p", "127.0.0.1:" + s["port"]] if s.get("port") else []) + [s["image"]]
            # stop + rm may fail when no previous container exists; that is fine.
            return [("cmd", D + ["stop", s["name"]], True), ("cmd", D + ["rm", s["name"]], True), ("cmd", run, False)]
        if t == "wait-http": return [("py", self.wait_http, s)]
        if t == "prune-cache": return [("cmd", D + ["builder", "prune", "-f"], False)]
        if t == "reclaim": return [("py", lambda s, out: out(self.a.guard.reclaim()["message"]) or True, s)]
        raise ValueError("Unknown step")

    def wait_http(self, s, out):
        deadline = time.monotonic() + int(s["timeout"]); last = ""
        while time.monotonic() < deadline:
            conn = http.client.HTTPConnection("127.0.0.1", int(s["port"]), timeout=5)
            try:
                conn.request("GET", s["url_path"]); code = conn.getresponse().status
                if 200 <= code < 400: out(f"HTTP {code} from 127.0.0.1:{s['port']}{s['url_path']}"); return True
                last = f"HTTP {code}"
            except OSError as e: last = str(e)
            finally: conn.close()
            time.sleep(2)
        out(f"Timed out after {s['timeout']}s waiting for 127.0.0.1:{s['port']}{s['url_path']} ({last})")
        return False

    # ---- run -------------------------------------------------------------------------------
    def run(self, name, trigger="manual"):
        wf = self.items.get(self.wf_name(name))
        if not wf: raise ValueError("Workflow not found")
        with self.a.lock:
            if any(j.get("workflow") == name and j["status"] == "running" for j in self.a.jobs.values()): raise ValueError("This workflow is already running")
            if sum(j["status"] == "running" for j in self.a.jobs.values()) >= 4: raise ValueError("Four jobs already running")
            key = uuid.uuid4().hex
            j = {"id": key, "status": "running", "lines": deque(maxlen=1000), "code": None, "workflow": name, "trigger": trigger,
                 "steps": [{"title": STEPS[s["type"]]["label"], "status": "pending", "seconds": None} for s in wf["steps"]], "cancel": False}
            self.a.jobs[key] = j
        threading.Thread(target=self.execute, args=(j, wf), daemon=True).start()
        self.a.log(f"Workflow {name} started ({trigger})")
        return self.a.result("Workflow started", job=key)

    def execute(self, j, wf):
        out = lambda line: j["lines"].append(str(line)[:4000].rstrip())
        started = time.monotonic(); ok = True
        for i, s in enumerate(wf["steps"]):
            st = j["steps"][i]
            if j["cancel"] or not ok: st["status"] = "skipped"; continue
            st["status"] = "running"; t0 = time.monotonic()
            out(f"━━ Step {i + 1}/{len(wf['steps'])}: {st['title']}")
            step_ok = True
            try:
                for kind, what, extra in self.ops(s):
                    if j["cancel"]: step_ok = False; break
                    if kind == "py":
                        step_ok = bool(what(extra, out))
                    else:
                        out("$ " + " ".join(shlex.quote(x) for x in what))
                        p = subprocess.Popen(what, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace", env=self.c.ENV, start_new_session=True, cwd="/")
                        j["process"] = p
                        timer = threading.Timer(1800, lambda: p.kill() if p.poll() is None else None); timer.start()
                        try:
                            for line in p.stdout: out(line)
                            code = p.wait()
                        finally: timer.cancel(); j.pop("process", None); p.stdout.close()
                        if code != 0 and not extra: step_ok = False; out(f"Exited with code {code}"); break
                        if code != 0: out(f"(ignored exit code {code})")
                    if not step_ok: break
            except (OSError, ValueError) as e:
                out("Error: " + str(e)); step_ok = False
            st["seconds"] = round(time.monotonic() - t0, 1)
            st["status"] = "cancelled" if j["cancel"] else "success" if step_ok else ("warning" if s.get("continue_on_error") else "failed")
            if not step_ok and not s.get("continue_on_error"): ok = False
        final = "cancelled" if j["cancel"] else "success" if ok else "failed"
        total = round(time.monotonic() - started, 1)
        out(f"━━ Workflow {final} in {total}s")
        with self.lock:
            self.history.appendleft({"workflow": wf["name"], "job": j["id"], "status": final, "seconds": total, "trigger": j["trigger"], "time": time.strftime("%Y-%m-%d %H:%M:%S")})
            self.a.save("workflow-history.json", list(self.history))
        self.a.log(f"Workflow {wf['name']} {final} in {total}s")
        if final == "failed":
            self.a.events_watch.notify("Workflow failed", f"{wf['name']} failed. Open Workflows for the output.")
        j["code"] = 0 if ok else 1
        j["status"] = final  # last, so anyone waiting sees history and notifications already done

    def cancel(self, job_id):
        j = self.a.jobs.get(self.c.identifier(job_id))
        if not j or not j.get("workflow"): raise ValueError("Workflow run not found")
        j["cancel"] = True
        p = j.get("process")
        if p and p.poll() is None: p.kill()
        return self.a.result("Cancelling…")

    # ---- file watching (opt-in per workflow) ------------------------------------------------
    def signature(self, root):
        count, newest = 0, 0.0
        for d, dirs, files in os.walk(root):
            dirs[:] = [x for x in dirs if x not in SKIP_DIRS and not x.startswith(".")]
            for f in files:
                try: newest = max(newest, os.stat(os.path.join(d, f)).st_mtime)
                except OSError: continue
                count += 1
                if count >= WATCH_FILE_CAP: return (count, newest)
        return (count, newest)

    def watch_tick(self):
        for name, wf in list(self.items.items()):
            if not wf.get("watch"): self.signatures.pop(name, None); continue
            root = next((s["path"] for s in wf["steps"] if s.get("path")), None)
            if not root or not os.path.isdir(root): continue
            sig = self.signature(root); prev = self.signatures.get(name)
            self.signatures[name] = sig
            if prev is not None and sig != prev:
                try: self.run(name, "file change")
                except ValueError: pass  # already running; next change triggers again

    def watch_loop(self):
        while True:
            time.sleep(WATCH_EVERY)
            if any(w.get("watch") for w in self.items.values()):
                try: self.watch_tick()
                except Exception as e: self.a.log("Workflow watch error: " + str(e)[:150])

    # ---- API -------------------------------------------------------------------------------
    def save(self):
        self.a.save("workflows.json", self.items)

    def action(self, d):
        a = d["action"]
        if a == "workflow-list":
            return self.a.result(workflows=list(self.items.values()), history=list(self.history), templates=TEMPLATES,
                                 steps={k: v for k, v in STEPS.items()},
                                 running={j["workflow"]: j["id"] for j in self.a.jobs.values() if j.get("workflow") and j["status"] == "running"})
        if a == "workflow-save":
            wf = self.validate(d.get("workflow") or {})
            old = d.get("previous")
            with self.lock:
                if old and old != wf["name"]: self.items.pop(self.wf_name(old), None)
                self.items[wf["name"]] = wf; self.save()
            return self.a.result(f"Saved workflow {wf['name']}", workflow=wf)
        if a == "workflow-delete":
            with self.lock: self.items.pop(self.wf_name(d.get("name")), None); self.save()
            return self.a.result("Workflow deleted")
        if a == "workflow-run": return self.run(d.get("name"))
        if a == "workflow-cancel": return self.cancel(d.get("job"))
        raise ValueError("Unknown workflow action")
