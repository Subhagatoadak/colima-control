#!/usr/bin/env python3
"""Local-only Colima controller. No third-party dependencies."""
import json, os, re, secrets, subprocess, shutil, threading, time, webbrowser, sys
from advanced import Advanced
from remote import Remote, COOKIE
from http.cookies import SimpleCookie
from urllib.parse import parse_qs
from pathlib import Path
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

TOKEN = secrets.token_urlsafe(32)
ROOT = Path(__file__).resolve().parent
PROFILE = os.environ.get("COLIMA_PROFILE", "default")
if not re.fullmatch(r"[\w.-]+", PROFILE): raise ValueError("Invalid profile")
CONTEXT = "colima" if PROFILE == "default" else "colima-" + PROFILE
DOCKER = ["docker", "--context", CONTEXT]
COLIMA = ["colima", "--profile", PROFILE]
ENV = {k:v for k,v in os.environ.items() if k not in ("DOCKER_HOST","DOCKER_CONTEXT")}
def run(args, timeout=30, input=None, cwd=None):
    try:
        p = subprocess.run(args, capture_output=True, text=True, timeout=timeout, env=ENV, input=input, cwd=cwd)
        return {"ok":p.returncode==0,"output":p.stdout,"error":p.stderr,"code":p.returncode}
    except (OSError, subprocess.TimeoutExpired) as e:
        return {"ok":False,"output":"","error":str(e)}
def rows(args):
    r=run(DOCKER+args+["--format","{{json .}}"])
    if r["ok"]:
        try: r["rows"]=[json.loads(line) for line in r["output"].splitlines() if line.strip()]
        except ValueError: r.update(ok=False,error="Invalid Docker JSON output")
    return r
def identifier(value):
    if not isinstance(value,str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.:/@-]{0,255}",value): raise ValueError("Invalid name or ID")
    return value
def project(value):
    p=Path(value).expanduser().resolve()
    if not p.is_dir(): raise ValueError("Project directory does not exist")
    return str(p)
def action(d):
    a=d.get("action")
    if a in ("vm-start","vm-start-current","vm-restart") and ADV: ADV.storage.ensure_ready()  # never start with a required drive unplugged
    if a=="vm-start":
        cpu=int(d.get("cpu",2)); mem=int(d.get("memory",2)); disk=int(d.get("disk",30))
        if not (1 <= cpu <= 16 and 1 <= mem <= 64 and 10 <= disk <= 2000): raise ValueError("Invalid resource limits")
        return run(COLIMA+["start","--cpu",str(cpu),"--memory",str(mem),"--disk",str(disk),"--runtime","docker"]+(["--vm-type","vz","--mount-type","virtiofs"] if sys.platform=="darwin" else []),300)  # Linux: Colima's defaults (QEMU)
    if a=="vm-start-current": return run(COLIMA+["start"],300)  # keeps the profile's existing CPU/RAM/disk
    if a in ("vm-stop","vm-restart"): return run(COLIMA+[a[3:]],180)
    if a=="vm-info":
        r=run(COLIMA[:1]+["list","--json"])
        for line in r["output"].splitlines():
            try: vm=json.loads(line)
            except ValueError: continue
            if vm.get("name")==PROFILE: return {"ok":True,"vm":{"status":vm.get("status"),"cpus":vm.get("cpus"),"memory_gib":round((vm.get("memory") or 0)/2**30,1),"disk_gib":round((vm.get("disk") or 0)/2**30),"runtime":vm.get("runtime"),"arch":vm.get("arch")}}
        return {"ok":True,"vm":None,"output":r["error"]}
    if a=="vm-status": return run(COLIMA+["status"])
    if a=="pull": return run(DOCKER+["pull",identifier(d["id"])],600)
    if a=="build": return run(DOCKER+["build","-t",identifier(d["id"]),project(d["path"])],900)
    if a in ("compose-up","compose-down","compose-logs","compose-ps"):
        cmds={"compose-up":["up","-d","--build"],"compose-down":["down"],"compose-logs":["logs","--tail","200"],"compose-ps":["ps"]}
        return run(DOCKER+["compose","--project-directory",project(d["path"])]+cmds[a],900)
    if a=="run":
        image=identifier(d["id"]); name=identifier(d["name"]); cmd=DOCKER+["run","-d","--name",name]
        if d.get("volume"):
            vol=str(d["volume"]); target=str(d.get("target") or "/data")
            if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,127}",vol) or not re.fullmatch(r"/[A-Za-z0-9_./-]{0,200}",target) or ".." in target: raise ValueError("Invalid volume or container path")
            cmd+=["-v",vol+":"+target]
        if d.get("port"):
            port=str(d["port"])
            if not re.fullmatch(r"[0-9]{1,5}:[0-9]{1,5}",port) or any(not 1<=int(x)<=65535 for x in port.split(":")): raise ValueError("Use HOST:CONTAINER ports")
            cmd+=["-p","127.0.0.1:"+port]
        return run(cmd+[image],300)
    if a=="containers-full":
        # ps -a and stats run concurrently; stats are merged in by container name.
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(2) as ex:
            ps,st=ex.submit(rows,["ps","-a"]),ex.submit(rows,["stats","--no-stream","--all"])
            ps,st=ps.result(),st.result()
        if not ps["ok"]: return ps
        stats={x.get("Name"):x for x in (st.get("rows") or [])}
        for r in ps["rows"]:
            s=stats.get(r.get("Names"),{})
            used,_,limit=s.get("MemUsage","").partition("/")
            r.update(cpu=s.get("CPUPerc"),mem_used=used.strip() or None,mem_limit=limit.strip() or None,mem_pct=s.get("MemPerc"))
        return {"ok":True,"rows":ps["rows"]}
    if a=="summary":
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(4) as ex:
            f=[ex.submit(rows,x) for x in (["ps","-a"],["image","ls"],["volume","ls"],["system","df"])]
            ps,im,vo,df=[x.result() for x in f]
        if not ps["ok"]: return ps
        du=shutil.disk_usage(os.path.expanduser("~"))
        return {"ok":True,"containers":ps["rows"],"running":sum(r.get("State")=="running" for r in ps["rows"]),"mac_free":du.free,"mac_total":du.total,
                "images":len(im.get("rows") or []),"volumes":len(vo.get("rows") or []),"disk":df.get("rows") or []}
    if a=="about":
        import resource
        rss=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        return {"ok":True,"version":"1.0","profile":PROFILE,"context":CONTEXT,"state_dir":str(ADV.root) if ADV else "",
                "rss_mb":round(rss/1048576 if sys.platform=="darwin" else rss/1024,1),"python":sys.version.split()[0]}
    commands={"start":["start"],"stop":["stop"],"restart":["restart"],"remove":["rm"],"logs":["logs","--tail","200"],"inspect":["inspect"],"image-inspect":["image","inspect"],"volume-inspect":["volume","inspect"],"network-inspect":["network","inspect"],"image-remove":["image","rm"],"volume-remove":["volume","rm"],"network-remove":["network","rm"]}
    if a in commands: return run(DOCKER+commands[a]+[identifier(d["id"])],120)
    raise ValueError("Unknown action")

ADV = None
REMOTE = None
STATIC = {"/app.js":("app.js","text/javascript; charset=utf-8"),"/learn.js":("learn.js","text/javascript; charset=utf-8"),"/app.css":("app.css","text/css; charset=utf-8"),
          "/favicon.svg":("favicon.svg","image/svg+xml"),"/apple-touch-icon.png":("apple-touch-icon.png","image/png")}
PUBLIC_ICONS = {"/favicon.svg","/apple-touch-icon.png"}  # iOS fetches home-screen icons without cookies

class Handler(BaseHTTPRequestHandler):
    def send(self, data, status=200, html=False):
        raw=data.encode() if html else json.dumps(data).encode()
        self.send_response(status); self.send_header("Content-Type","text/html; charset=utf-8" if html else "application/json")
        self.send_header("Cache-Control","no-store"); self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Content-Security-Policy","default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
        self.send_header("Content-Length",str(len(raw))); self.end_headers(); self.wfile.write(raw)
    def static(self,name,ctype):
        raw=(ROOT/name).read_bytes()
        self.send_response(200);self.send_header("Content-Type",ctype);self.send_header("Cache-Control","no-cache")
        self.send_header("X-Content-Type-Options","nosniff");self.send_header("Content-Length",str(len(raw)));self.end_headers();self.wfile.write(raw)
    def trusted(self):
        host=f"127.0.0.1:{self.server.server_port}"
        return self.headers.get("Host")==host
    def auth(self):
        return self.trusted() and secrets.compare_digest(self.headers.get("X-Control-Token",""),TOKEN)
    def origin_ok(self):
        return self.headers.get("Origin") == f"http://127.0.0.1:{self.server.server_port}"
    def allowed_action(self,a): return True
    REMOTE_MODE="0"
    def do_GET(self):
        if not self.trusted(): return self.send({"error":"Invalid host"},403)
        if self.path=="/": return self.send((ROOT/"index.html").read_text().replace("__TOKEN__",TOKEN).replace("__PROFILE__",PROFILE).replace("__REMOTE__",self.REMOTE_MODE),html=True)
        if self.path in STATIC: return self.static(*STATIC[self.path])
        if not self.auth(): return self.send({"error":"Unauthorized"},403)
        commands={"/api/containers":["ps","-a"],"/api/images":["image","ls"],"/api/volumes":["volume","ls"],"/api/networks":["network","ls"],"/api/stats":["stats","--no-stream"]}
        if self.path in commands:return self.send(rows(commands[self.path]))
        if self.path=="/api/advanced":return self.send(ADV.overview())
        if self.path=="/api/status":return self.send({"vm":run(COLIMA+["status"]),"docker":run(DOCKER+["version","--format","{{.Server.Version}}"]),"profile":PROFILE,"context":CONTEXT})
        if self.path=="/api/disk":return self.send(run(DOCKER+["system","df"]))
        self.send({"error":"Not found"},404)
    def do_POST(self):
        if not self.auth() or not self.origin_ok():return self.send({"error":"Unauthorized"},403)
        if self.path!="/api/action":return self.send({"error":"Not found"},404)
        try:
            n=int(self.headers.get("Content-Length",0))
            if not 0<n<=262144: raise ValueError("Invalid request length")
            d=json.loads(self.rfile.read(n))
            a=d.get("action","")
            if not self.allowed_action(a):return self.send({"ok":False,"error":"Remote access settings can only be changed on the Mac."},403)
            d["_remote"]=self.REMOTE_MODE=="1"  # set server-side; never trusted from the client
            if a.startswith("remote-"):return self.send(REMOTE.action(d))
            self.send(ADV.action(d) if a.startswith(("workspace-","job-","snapshot-","memguard-","events-","workflow-","disk-","storage-","kube-","cloud-")) or a in ("diagnose","remediate","prune-cache","memory-status","memory-limit") else action(d))
        except (ValueError,TypeError,KeyError,AttributeError,OSError,subprocess.TimeoutExpired) as e:self.send({"ok":False,"error":str(e)},400)
PAIR_PAGE = """<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Colima Control</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f7f8fa;color:#0b1424;font:15px -apple-system,BlinkMacSystemFont,sans-serif}
div{max-width:420px;background:#fff;border:1px solid #e1e5eb;border-radius:14px;padding:28px;margin:16px}h1{font-size:20px;margin:0 0 10px}p{color:#4a5568;line-height:1.5}</style></head>
<body><div><h1>%s</h1><p>%s</p></div></body></html>"""

class RemoteHandler(Handler):
    """Serves the dashboard on the Tailscale IP to the owner's own paired devices."""
    def trusted(self):
        return self.headers.get("Host","") in REMOTE.allowed_hosts() and REMOTE.peer_ok(self.client_address[0])
    def has_session(self):
        c=SimpleCookie()
        try:c.load(self.headers.get("Cookie",""))
        except Exception:return False
        return COOKIE in c and REMOTE.valid_session(c[COOKIE].value)
    def auth(self):
        return self.trusted() and self.has_session() and secrets.compare_digest(self.headers.get("X-Control-Token",""),TOKEN)
    def origin_ok(self):
        return self.headers.get("Origin") == "http://"+self.headers.get("Host","")
    def allowed_action(self,a): return a=="remote-status" or not a.startswith("remote-")
    REMOTE_MODE="1"
    def page(self,title,text,status):
        return self.send(PAIR_PAGE%(title,text),status,html=True)
    def do_GET(self):
        if not self.trusted():return self.page("Not allowed","Only devices signed in to the same Tailscale account as this Mac can open Colima Control.",403)
        path,_,query=self.path.partition("?")
        if path=="/pair":
            key=parse_qs(query).get("key",[""])[0]
            if not secrets.compare_digest(key,REMOTE.key()):return self.page("Pairing link expired","Open Colima Control on your Mac, go to Remote access, and copy the current pairing link.",403)
            self.send_response(303);self.send_header("Location","/");self.send_header("Cache-Control","no-store")
            self.send_header("Set-Cookie",f"{COOKIE}={REMOTE.session()}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Strict")
            self.send_header("Content-Length","0");self.end_headers();return
        if (path=="/" or (path in STATIC and path not in PUBLIC_ICONS)) and not self.has_session():return self.page("Pair this device","On your Mac, open Colima Control → Remote access and open the pairing link on this device.",401)
        return super().do_GET()

if __name__=="__main__":
    ADV=Advanced(sys.modules[__name__])
    REMOTE=Remote(sys.modules[__name__],ADV.root,RemoteHandler)
    REMOTE.autostart()
    def retry_remote():
        while True:
            time.sleep(60)
            if REMOTE.settings["enabled"] and not REMOTE.server:REMOTE.autostart()
    threading.Thread(target=retry_remote,daemon=True).start()
    if REMOTE.server:print("Remote access (Tailscale):",REMOTE.pair_url().split("/pair")[0],flush=True)
    threading.Thread(target=ADV.loop,daemon=True).start()
    ADV.events_watch.start()
    threading.Thread(target=ADV.workflows.watch_loop,daemon=True).start()
    threading.Thread(target=ADV.storage.watch_forever,daemon=True).start()
    server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
    url=f"http://127.0.0.1:{server.server_port}"
    print("Colima Control:",url,flush=True)
    if os.environ.get("NO_BROWSER")!="1":threading.Timer(.3,lambda:webbrowser.open(url)).start()
    try:server.serve_forever()
    except KeyboardInterrupt:server.server_close()
