"""Practice clouds: the floci AWS, Azure and GCP emulators, each one container inside Colima's Docker VM.

The app starts the containers itself (same name, image and mounts the floci CLI uses) so it can bind them to
127.0.0.1 only; floci's own start publishes the port on every network interface. The floci CLI is then used for
what it does best (env, reset). By default every start is a clean cloud (state in memory). With "keep data" on,
the container runs with FLOCI_STORAGE_MODE=persistent and its state lives in a named Docker volume, so it survives
stop/start and can be backed up like any other volume. All commands are fixed argument lists; nothing runs through a shell.
"""
import json, os, shutil, subprocess, urllib.request
from concurrent.futures import ThreadPoolExecutor

PATHS = ["/opt/homebrew/bin", "/usr/local/bin"]
CLOUDS = {
    "aws": {"label": "AWS", "container": "floci", "image": "floci/floci:latest", "port": 4566, "volume": "floci-aws-data",
            "env": ["AWS_ENDPOINT_URL=http://localhost.floci.io:4566", "AWS_ACCESS_KEY_ID=test", "AWS_SECRET_ACCESS_KEY=test", "AWS_DEFAULT_REGION=us-east-1"],
            "try": ['eval "$(floci aws env)"', "aws s3 mb s3://my-bucket", "aws s3 ls", "aws sqs create-queue --queue-name jobs",
                    "aws dynamodb list-tables"]},
    "az": {"label": "Azure", "container": "floci-az", "image": "floci/floci-az:latest", "port": 4577, "volume": "floci-az-data",
           "env": ["AZURE_STORAGE_CONNECTION_STRING=(Azurite-style dev account devstoreaccount1, see floci az env)"],
           "try": ['eval "$(floci az env)"', "floci az setup   # once: lets the az CLI talk to the emulator",
                   'curl -X PUT "http://localhost:4577/devstoreaccount1/my-container?restype=container" -H "x-ms-version: 2021-08-06"']},
    "gcp": {"label": "GCP", "container": "floci-gcp", "image": "floci/floci-gcp:latest", "port": 4588, "volume": "floci-gcp-data",
            "env": ["STORAGE_EMULATOR_HOST=http://localhost:4588", "PUBSUB_EMULATOR_HOST=localhost:4588", "FIRESTORE_EMULATOR_HOST=localhost:4588"],
            "try": ['eval "$(floci gcp env)"', 'curl -X POST "http://localhost:4588/storage/v1/b?project=demo" -H "content-type: application/json" -d \'{"name":"my-bucket"}\'',
                    'curl "http://localhost:4588/storage/v1/b?project=demo"']},
}
DATA = "/app/data"


class Floci:
    def __init__(self, adv):
        self.a, self.c = adv, adv.c
        self.settings = adv.load("floci.json", {})

    def wants_persist(self, key): return bool((self.settings.get(key) or {}).get("persist"))

    # ---- environment -----------------------------------------------------------------------
    def env(self):
        env = dict(self.c.ENV)  # no DOCKER_HOST: floci would mount that (Mac) path into its container
        env["DOCKER_CONTEXT"] = self.c.CONTEXT
        env["PATH"] = os.pathsep.join(PATHS + [env.get("PATH", "")])
        return env

    def cli(self): return shutil.which("floci", path=self.env()["PATH"])

    def run(self, args, timeout=30):
        try:
            p = subprocess.run(args, capture_output=True, text=True, timeout=timeout, env=self.env(), cwd="/")
            return {"ok": p.returncode == 0, "output": p.stdout, "error": p.stderr.strip(), "code": p.returncode}
        except (OSError, subprocess.TimeoutExpired) as e:
            return {"ok": False, "output": "", "error": str(e)}

    @staticmethod
    def cloud(v):
        if v not in CLOUDS: raise ValueError("Choose aws, az or gcp")
        return v

    def job(self, steps, timeout=900):
        return self.a.job([{"args": s, "cwd": "/", "env": self.env()} if isinstance(s, list) else {"cwd": "/", "env": self.env(), **s} for s in steps], timeout)

    # ---- read --------------------------------------------------------------------------------
    def inspect(self, name):
        r = self.c.run(self.c.DOCKER + ["inspect", name], 15)
        if not r["ok"]: return None
        try: return json.loads(r["output"])[0]
        except (ValueError, IndexError): return None

    @staticmethod
    def private(info):
        binds = [b for bs in ((info.get("HostConfig") or {}).get("PortBindings") or {}).values() for b in bs or []]
        return bool(binds) and all(b.get("HostIp") == "127.0.0.1" for b in binds)

    @staticmethod
    def data_volume(info):
        return next((m.get("Name") for m in info.get("Mounts") or [] if m.get("Destination") == DATA and m.get("Type") == "volume"), None)

    @staticmethod
    def persistent(info):
        return "FLOCI_STORAGE_MODE=persistent" in ((info.get("Config") or {}).get("Env") or [])

    @staticmethod
    def health(port):
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/_floci/health", timeout=3) as r:
                return json.loads(r.read().decode() or "{}")
        except (OSError, ValueError):
            return None

    def one(self, key):
        spec = CLOUDS[key]
        info = self.inspect(spec["container"])
        out = {"id": key, "label": spec["label"], "container": spec["container"], "image": spec["image"], "port": spec["port"],
               "endpoint": f"http://localhost:{spec['port']}", "env": spec["env"], "try": spec["try"],
               "exists": bool(info), "running": False, "persist": self.wants_persist(key), "ready": False, "private": True, "volume": spec["volume"], "services": [], "version": None,
               "image_present": self.c.run(self.c.DOCKER + ["image", "inspect", "--format", "{{.Size}}", spec["image"]], 10)["ok"]}
        if info:
            st = info.get("State") or {}
            out.update(running=bool(st.get("Running")), state=st.get("Status"), private=self.private(info), persist_active=self.persistent(info), volume=self.data_volume(info) or spec["volume"],
                       started=st.get("StartedAt"))
        if out["running"]:
            h = self.health(spec["port"])
            if h:
                out.update(ready=h.get("status") == "UP", version=h.get("version"), services=sorted(k for k, v in (h.get("services") or {}).items() if v == "running"))
        return out

    def status(self):
        with ThreadPoolExecutor(3) as ex: clouds = list(ex.map(self.one, CLOUDS))
        running = [x["container"] for x in clouds if x["running"]]
        if running:
            r = self.c.run(self.c.DOCKER + ["stats", "--no-stream", "--format", "{{.Name}}\t{{.MemUsage}}"] + running, 20)
            mem = dict(l.split("\t", 1) for l in r["output"].splitlines() if "\t" in l) if r["ok"] else {}
            for x in clouds: x["memory"] = (mem.get(x["container"]) or "").split(" / ")[0] or None
        cli = self.cli(); ver = None
        if cli:
            v = self.run([cli, "--version"], 10)
            ver = (v["output"].strip().split() or [None])[-1] if v["ok"] else "installed"
        return self.a.result(cli=ver, clouds=clouds)

    # ---- change ------------------------------------------------------------------------------
    def run_args(self, key, volume=None):
        s = CLOUDS[key]
        keep = ["-e", "FLOCI_STORAGE_MODE=persistent"] if self.wants_persist(key) else []
        return self.c.DOCKER + ["run", "-d", "--name", s["container"], "--label", "colima-control.floci=" + key, *keep,
                                "-p", f"127.0.0.1:{s['port']}:{s['port']}",
                                "-v", "/var/run/docker.sock:/var/run/docker.sock",  # the VM's socket: floci starts helper containers (Lambda, databases)
                                "-v", f"{volume or s['volume']}:{DATA}", s["image"]]

    def start(self, key):
        key = self.cloud(key); s = CLOUDS[key]
        info = self.inspect(s["container"])
        steps = []
        ok = info and self.private(info) and self.persistent(info) == self.wants_persist(key)  # else recreate it the way it should be
        if ok and info.get("State", {}).get("Running"): return self.a.result(f"{s['label']} emulator is already running")
        if ok:
            steps.append(self.c.DOCKER + ["start", s["container"]])
        else:
            if info:  # made by `floci start` (open on every network interface) or "keep data" changed: recreate, keeping its data volume
                vol = self.data_volume(info)
                steps.append(self.c.DOCKER + ["rm", "-f", s["container"]])
                steps.append(self.run_args(key, vol))
            else:
                if not self.c.run(self.c.DOCKER + ["image", "inspect", s["image"]], 10)["ok"]:
                    steps.append(self.c.DOCKER + ["pull", s["image"]])
                steps.append(self.run_args(key))
        cli = self.cli()
        if cli: steps.append({"args": [cli, key, "wait", "--timeout", "90s"], "optional": True})
        self.a.log(f"Starting the {s['label']} practice cloud")
        return self.job(steps, 900)

    def stop(self, key):
        key = self.cloud(key); s = CLOUDS[key]
        self.a.log(f"Stopping the {s['label']} practice cloud")
        return self.job([self.c.DOCKER + ["stop", "-t", "10", s["container"]]], 120)

    def reset(self, key):
        key = self.cloud(key); cli = self.cli()
        if not cli: raise ValueError("Reset needs the floci CLI: brew install floci-io/floci/floci")
        r = self.run([cli, key, "reset", "--yes"], 120)
        if not r["ok"]: raise ValueError(r["error"] or "Reset failed. Is the emulator running?")
        self.a.log(f"Reset the {CLOUDS[key]['label']} practice cloud")
        return self.a.result(r["output"].strip() or "Every resource was deleted")

    def remove(self, key):
        key = self.cloud(key); s = CLOUDS[key]
        info = self.inspect(s["container"])
        vol = (self.data_volume(info) if info else None) or s["volume"]
        self.a.log(f"Removing the {s['label']} practice cloud and its data")
        return self.job([{"args": self.c.DOCKER + ["rm", "-f", s["container"]], "optional": True},
                         {"args": self.c.DOCKER + ["volume", "rm", vol], "optional": True}], 120)

    def set_persist(self, key, on):
        key = self.cloud(key)
        self.settings.setdefault(key, {})["persist"] = bool(on); self.a.save("floci.json", self.settings)
        label = CLOUDS[key]["label"]
        self.a.log(f"{label} practice cloud: keep data {'on' if on else 'off'}")
        info = self.inspect(CLOUDS[key]["container"])
        if info and (info.get("State") or {}).get("Running"): return self.start(key)  # recreate now so the change applies
        return self.a.result(f"{label}: " + ("data is kept between restarts" if on else "every start is a clean cloud"))

    def logs(self, key):
        key = self.cloud(key)
        r = self.c.run(self.c.DOCKER + ["logs", "--tail", "300", "--timestamps", CLOUDS[key]["container"]], 30)
        if not r["ok"]: raise ValueError(r.get("error") or "No logs. Has the emulator been started?")
        return self.a.result((r.get("output") or "") + (r.get("error") or ""))

    def env_text(self, key):
        key = self.cloud(key); cli = self.cli()
        if not cli: return self.a.result("\n".join("export " + e for e in CLOUDS[key]["env"]))
        r = self.run([cli, key, "env"], 15)
        return self.a.result(r["output"].strip() if r["ok"] else "\n".join("export " + e for e in CLOUDS[key]["env"]))

    # ---- API ---------------------------------------------------------------------------------
    def action(self, d):
        a = d["action"]
        if a == "cloud-status": return self.status()
        if a == "cloud-start": return self.start(d.get("cloud"))
        if a == "cloud-stop": return self.stop(d.get("cloud"))
        if a == "cloud-reset": return self.reset(d.get("cloud"))
        if a == "cloud-remove": return self.remove(d.get("cloud"))
        if a == "cloud-persist": return self.set_persist(d.get("cloud"), d.get("on") is True)
        if a == "cloud-logs": return self.logs(d.get("cloud"))
        if a == "cloud-env": return self.env_text(d.get("cloud"))
        raise ValueError("Unknown practice cloud action")
