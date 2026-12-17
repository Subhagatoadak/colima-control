"""Kubernetes clusters with k3d: each cluster is a few containers inside Colima's Docker VM.

Many clusters can run side by side (each about 300-600 MB). Every cluster's API listens on 127.0.0.1 only.
kubectl contexts are named k3d-<cluster>; creating a cluster never changes your current kubectl context
unless you ask for it. All commands are fixed argument lists; nothing runs through a shell.
"""
import json, os, re, shutil, socket, subprocess
from pathlib import Path

NAME = re.compile(r"[a-z][a-z0-9-]{0,30}")
K8S_NAME = re.compile(r"[a-z0-9]([-a-z0-9.]{0,251}[a-z0-9])?")
NAMESPACE = re.compile(r"[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?")
K3S_IMAGE = re.compile(r"rancher/k3s:v\d+\.\d+\.\d+-k3s\d+")
MEMORY = re.compile(r"(\d{1,5})([mg])")
KINDS = {"deployment", "statefulset", "daemonset"}
REGISTRY = "registry.localhost"
REGISTRY_PORT = 5050
PATHS = ["/opt/homebrew/bin", "/usr/local/bin"]


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0)); return s.getsockname()[1]


class Kube:
    def __init__(self, adv):
        self.a, self.c = adv, adv.c

    # ---- environment -----------------------------------------------------------------------
    def env(self):
        home = Path(os.environ.get("COLIMA_HOME", Path.home() / ".colima"))
        env = dict(self.c.ENV)
        env["DOCKER_HOST"] = "unix://" + str(home / self.c.PROFILE / "docker.sock")  # k3d talks to Colima's Docker
        env["PATH"] = os.pathsep.join(PATHS + [env.get("PATH", "")])
        return env

    def tool(self, name):
        return shutil.which(name, path=self.env()["PATH"])

    def run(self, args, timeout=30, input=None):
        try:
            p = subprocess.run(args, capture_output=True, text=True, timeout=timeout, env=self.env(), input=input, cwd="/")
            return {"ok": p.returncode == 0, "output": p.stdout, "error": p.stderr.strip(), "code": p.returncode}
        except (OSError, subprocess.TimeoutExpired) as e:
            return {"ok": False, "output": "", "error": str(e)}

    def need(self):
        k3d, kubectl = self.tool("k3d"), self.tool("kubectl")
        if not k3d: raise ValueError("k3d is not installed. Install it with: brew install k3d")
        if not kubectl: raise ValueError("kubectl is not installed. Install it with: brew install kubectl")
        return k3d, kubectl

    def job(self, steps, timeout=900):
        env_steps = [{"args": s, "cwd": "/", "env": self.env()} if isinstance(s, list) else {"cwd": "/", "env": self.env(), **s} for s in steps]
        return self.a.job(env_steps, timeout)

    # ---- validation --------------------------------------------------------------------------
    @staticmethod
    def name(v):
        if not isinstance(v, str) or not NAME.fullmatch(v): raise ValueError("Cluster names use lowercase letters, numbers and dashes, starting with a letter (max 31)")
        return v

    @staticmethod
    def ns(v):
        if not isinstance(v, str) or not NAMESPACE.fullmatch(v): raise ValueError("Invalid namespace")
        return v

    @staticmethod
    def obj(v):
        if not isinstance(v, str) or not K8S_NAME.fullmatch(v): raise ValueError("Invalid Kubernetes object name")
        return v

    def ctx(self, cluster): return "k3d-" + self.name(cluster)

    def kubectl(self, cluster, *args, timeout=20, input=None):
        _, kubectl = self.need()
        return self.run([kubectl, "--context", self.ctx(cluster), "--request-timeout", "15s", *args], timeout, input)

    # ---- read --------------------------------------------------------------------------------
    def clusters(self):
        k3d, _ = self.need()
        r = self.run([k3d, "cluster", "list", "-o", "json"])
        if not r["ok"]: raise ValueError(r["error"] or "k3d could not list clusters. Is Docker running?")
        kubectl = self.tool("kubectl")
        ctxs = self.run([kubectl, "config", "get-contexts", "-o", "name"], 10)["output"].split() if kubectl else []
        out = []
        for c in json.loads(r["output"] or "[]"):
            nodes = c.get("nodes") or []
            server = next((n for n in nodes if n.get("role") == "server"), {})
            binding = ((server.get("serverOpts") or {}).get("kubeAPI") or {}).get("Binding") or {}
            lb = next((n for n in nodes if n.get("role") == "loadbalancer"), {})
            ports = sorted({f"{m.get('HostPort')}→{p.split('/')[0]}" for p, ms in (lb.get("portMappings") or {}).items() if p != "6443/tcp" for m in ms or [] if m.get("HostPort")})
            out.append({"name": c["name"], "context": "k3d-" + c["name"],
                        "servers": c.get("serversCount", 0), "servers_running": c.get("serversRunning", 0),
                        "agents": c.get("agentsCount", 0), "agents_running": c.get("agentsRunning", 0),
                        "running": c.get("serversRunning", 0) > 0, "api": f"{binding.get('HostIp') or '0.0.0.0'}:{binding.get('HostPort')}" if binding.get("HostPort") else None,
                        "ports": ports, "ready": ("k3d-" + c["name"]) in ctxs, "registry": any("registry" in str(n.get("name", "")) for n in nodes)})
        return out

    def current_context(self):
        kubectl = self.tool("kubectl")
        if not kubectl: return None
        r = self.run([kubectl, "config", "current-context"], 10)
        return r["output"].strip() if r["ok"] else None

    def registry(self):
        k3d = self.tool("k3d")
        if not k3d: return None
        r = self.run([k3d, "registry", "list", "-o", "json"])
        try: regs = json.loads(r["output"] or "[]") if r["ok"] else []
        except ValueError: regs = []
        for g in regs:
            if g.get("name") == "k3d-" + REGISTRY:
                return {"name": g["name"], "host": f"localhost:{REGISTRY_PORT}", "in_cluster": f"k3d-{REGISTRY}:{REGISTRY_PORT}", "running": (g.get("State") or {}).get("Running", False)}
        return None

    def status(self):
        k3d, kubectl = self.tool("k3d"), self.tool("kubectl")
        res = {"k3d": None, "kubectl": bool(kubectl), "clusters": [], "context": self.current_context(), "registry": None}
        if k3d:
            v = self.run([k3d, "version"], 10)
            res["k3d"] = (v["output"].splitlines() or ["k3d"])[0].replace("k3d version ", "") if v["ok"] else "installed"
            try: res["clusters"] = self.clusters(); res["registry"] = self.registry()
            except ValueError as e: res["error"] = str(e)
        return self.a.result(**res)

    def nodes(self, cluster):
        r = self.kubectl(cluster, "get", "nodes", "-o", "json")
        if not r["ok"]: raise ValueError(r["error"] or "Cluster is not reachable. Is it running?")
        out = []
        for n in json.loads(r["output"]).get("items", []):
            labels, st = n["metadata"].get("labels", {}), n.get("status", {})
            ready = next((c.get("status") for c in st.get("conditions", []) if c.get("type") == "Ready"), "Unknown")
            roles = [k.split("/", 1)[1] for k in labels if k.startswith("node-role.kubernetes.io/")] or ["worker"]
            out.append({"name": n["metadata"]["name"], "roles": ", ".join(sorted(set(roles))), "ready": ready == "True",
                        "version": st.get("nodeInfo", {}).get("kubeletVersion"), "cpu": st.get("capacity", {}).get("cpu"), "memory": st.get("capacity", {}).get("memory")})
        return out

    def workloads(self, cluster):
        r = self.kubectl(cluster, "get", "pods,deployments,services", "-A", "-o", "json", timeout=30)
        if not r["ok"]: raise ValueError(r["error"] or "Cluster is not reachable. Is it running?")
        pods, deps, svcs = [], [], []
        for it in json.loads(r["output"]).get("items", []):
            md, st, sp = it["metadata"], it.get("status", {}), it.get("spec", {})
            if it["kind"] == "Pod":
                cs = st.get("containerStatuses") or []
                reason = next((s.get("state", {}).get("waiting", {}).get("reason") for s in cs if s.get("state", {}).get("waiting")), None)
                pods.append({"namespace": md["namespace"], "name": md["name"], "phase": reason or st.get("phase"),
                             "ready": f"{sum(1 for s in cs if s.get('ready'))}/{len(cs) or len(sp.get('containers', []))}",
                             "restarts": sum(s.get("restartCount", 0) for s in cs), "node": sp.get("nodeName"), "created": md.get("creationTimestamp")})
            elif it["kind"] == "Deployment":
                deps.append({"namespace": md["namespace"], "name": md["name"], "ready": f"{st.get('readyReplicas', 0)}/{sp.get('replicas', 0)}", "replicas": sp.get("replicas", 0)})
            elif it["kind"] == "Service":
                svcs.append({"namespace": md["namespace"], "name": md["name"], "type": sp.get("type"), "ports": ", ".join(f"{p.get('port')}{'→' + str(p['nodePort']) if p.get('nodePort') else ''}/{p.get('protocol', 'TCP')}" for p in sp.get("ports") or [])})
        return {"pods": pods, "deployments": deps, "services": svcs}

    # ---- change ------------------------------------------------------------------------------
    def create(self, d):
        k3d, _ = self.need()
        name = self.name(d.get("name"))
        if any(c["name"] == name for c in self.clusters()): raise ValueError(f"A cluster called {name} already exists")
        servers, agents = int(d.get("servers", 1)), int(d.get("agents", 0))
        if not (1 <= servers <= 3 and 0 <= agents <= 5): raise ValueError("Use 1-3 servers and 0-5 agents")
        args = [k3d, "cluster", "create", name, "--servers", str(servers), "--agents", str(agents),
                "--api-port", f"127.0.0.1:{free_port()}", "--kubeconfig-update-default",
                "--kubeconfig-switch-context=" + ("true" if d.get("switch") else "false"), "--wait", "--timeout", "300s"]
        image = (d.get("image") or "").strip()
        if image:
            if not K3S_IMAGE.fullmatch(image): raise ValueError("Kubernetes version must look like rancher/k3s:v1.35.5-k3s1")
            args += ["--image", image]
        for p in d.get("ports") or []:
            m = re.fullmatch(r"(\d{1,5}):(\d{1,5})", str(p).strip())
            if not m or not all(0 < int(x) < 65536 for x in m.groups()): raise ValueError(f"Port mapping {p!r} should look like 8080:80")
            args += ["-p", f"127.0.0.1:{m.group(1)}:{m.group(2)}@loadbalancer"]
        if d.get("no_traefik"): args += ["--k3s-arg", "--disable=traefik@server:*"]
        mem = (d.get("memory") or "").strip().lower()
        if mem:
            m = MEMORY.fullmatch(mem)
            mb = (int(m.group(1)) * (1024 if m.group(2) == "g" else 1)) if m else 0
            if not 256 <= mb <= 16384: raise ValueError("Memory per node should look like 768m or 1g (256m to 16g)")
            args += ["--servers-memory", mem] + (["--agents-memory", mem] if agents else [])
        steps = []
        if d.get("registry"):
            if not self.registry():
                steps.append([k3d, "registry", "create", REGISTRY, "--port", f"127.0.0.1:{REGISTRY_PORT}"])
            args += ["--registry-use", f"k3d-{REGISTRY}:{REGISTRY_PORT}"]
        steps.append(args)
        self.a.log(f"Creating Kubernetes cluster {name} ({servers} server{'s' if servers > 1 else ''}, {agents} agent{'s' if agents != 1 else ''})")
        return self.job(steps, 900)

    def simple(self, verb, cluster):
        k3d, _ = self.need()
        name = self.name(cluster)
        self.a.log(f"Kubernetes cluster {name}: {verb}")
        return self.job([[k3d, "cluster", verb, name]], 600)

    def use(self, cluster):
        _, kubectl = self.need()
        r = self.run([kubectl, "config", "use-context", self.ctx(cluster)], 10)
        if not r["ok"]: raise ValueError(r["error"] or "Could not switch context")
        return self.a.result(f"kubectl now uses {self.ctx(cluster)}")

    def apply(self, cluster, manifest, dry_run=False):
        if not isinstance(manifest, str) or not manifest.strip(): raise ValueError("Paste a Kubernetes manifest (YAML or JSON)")
        if len(manifest) > 200_000: raise ValueError("Manifest is too large (200 KB max)")
        args = ["apply", "-f", "-"] + (["--dry-run=server"] if dry_run else [])
        r = self.kubectl(cluster, *args, timeout=60, input=manifest)
        if not r["ok"]: raise ValueError(r["error"] or "kubectl apply failed")
        if not dry_run: self.a.log(f"Applied a manifest to {cluster}")
        return self.a.result(r["output"].strip() or "Applied")

    def import_image(self, cluster, image):
        k3d, _ = self.need()
        img = self.c.identifier(image)
        self.a.log(f"Importing image {img} into {cluster}")
        return self.job([[k3d, "image", "import", img, "-c", self.name(cluster)]], 900)

    def logs(self, cluster, ns, pod):
        r = self.kubectl(cluster, "logs", "-n", self.ns(ns), self.obj(pod), "--all-containers", "--tail", "400", "--timestamps", timeout=30)
        if not r["ok"]: raise ValueError(r["error"] or "No logs")
        return self.a.result(r["output"])

    def restart(self, cluster, ns, kind, name):
        if kind not in KINDS: raise ValueError("Only deployments, statefulsets and daemonsets can be restarted")
        r = self.kubectl(cluster, "rollout", "restart", "-n", self.ns(ns), f"{kind}/{self.obj(name)}")
        if not r["ok"]: raise ValueError(r["error"] or "Restart failed")
        return self.a.result(r["output"].strip())

    def scale(self, cluster, ns, name, replicas):
        n = int(replicas)
        if not 0 <= n <= 50: raise ValueError("Replicas must be 0-50")
        r = self.kubectl(cluster, "scale", "-n", self.ns(ns), f"deployment/{self.obj(name)}", f"--replicas={n}")
        if not r["ok"]: raise ValueError(r["error"] or "Scale failed")
        return self.a.result(r["output"].strip())

    def delete_pod(self, cluster, ns, pod):
        r = self.kubectl(cluster, "delete", "pod", "-n", self.ns(ns), self.obj(pod), "--wait=false")
        if not r["ok"]: raise ValueError(r["error"] or "Delete failed")
        return self.a.result(r["output"].strip())

    # ---- API ---------------------------------------------------------------------------------
    def action(self, d):
        a = d["action"]
        if a == "kube-status": return self.status()
        if a == "kube-nodes": return self.a.result(nodes=self.nodes(d.get("cluster")))
        if a == "kube-workloads": return self.a.result(**self.workloads(d.get("cluster")))
        if a == "kube-create": return self.create(d)
        if a in ("kube-start", "kube-stop", "kube-delete"): return self.simple(a[5:], d.get("cluster"))
        if a == "kube-use": return self.use(d.get("cluster"))
        if a == "kube-apply": return self.apply(d.get("cluster"), d.get("manifest"), bool(d.get("dry_run")))
        if a == "kube-import": return self.import_image(d.get("cluster"), d.get("image"))
        if a == "kube-logs": return self.logs(d.get("cluster"), d.get("namespace"), d.get("pod"))
        if a == "kube-restart": return self.restart(d.get("cluster"), d.get("namespace"), d.get("kind", "deployment"), d.get("name"))
        if a == "kube-scale": return self.scale(d.get("cluster"), d.get("namespace"), d.get("name"), d.get("replicas"))
        if a == "kube-delete-pod": return self.delete_pod(d.get("cluster"), d.get("namespace"), d.get("pod"))
        raise ValueError("Unknown Kubernetes action")
