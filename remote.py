"""Remote access over Tailscale.

A second HTTP listener is bound only to this Mac's Tailscale IPv4 address (never 0.0.0.0), so it is unreachable
from the LAN or internet. Every request must come from a tailnet device owned by the same Tailscale user
(`tailscale whois`), name an allowed Host, and carry a session cookie obtained once via a secret pairing link.
Container ports can be shared to the tailnet with `tailscale serve --tcp`. Remote settings are managed from the
Mac only.
"""
import hashlib, hmac, ipaddress, json, os, secrets, shutil, threading, time
from http.server import ThreadingHTTPServer

CLI_CANDIDATES = ["tailscale", "/Applications/Tailscale.app/Contents/MacOS/Tailscale"]
TAILNET_V4 = ipaddress.ip_network("100.64.0.0/10")
COOKIE = "cc_remote"


class Remote:
    def __init__(self, core, state_dir, handler_cls):
        self.c, self.root, self.handler_cls = core, state_dir, handler_cls
        self.settings = {"enabled": False, "port": int(os.environ.get("COLIMA_CONTROL_PORT", 8484))}
        try: self.settings.update(json.loads((self.root / "remote.json").read_text()))
        except FileNotFoundError: pass
        self.server = None; self.info = {}; self.error = ""
        self.whois_cache = {}; self.lock = threading.RLock()

    # ---- Tailscale CLI ---------------------------------------------------------------------
    def cli(self):
        for c in CLI_CANDIDATES:
            p = shutil.which(c) or (c if os.access(c, os.X_OK) else None)
            if p: return p
        return None

    def ts(self, *args, timeout=15):
        cli = self.cli()
        if not cli: return {"ok": False, "output": "", "error": "Tailscale is not installed. Install it from tailscale.com or the App Store."}
        return self.c.run([cli, *args], timeout, cwd="/")

    def ts_status(self):
        r = self.ts("status", "--json")
        try: data = json.loads(r["output"]) if r["output"].strip() else {}
        except ValueError: data = {}
        me = data.get("Self") or {}
        uid = me.get("UserID")
        users = data.get("User") or {}
        ip = next((a for a in me.get("TailscaleIPs") or [] if ipaddress.ip_address(a).version == 4), None)
        dns = (me.get("DNSName") or "").rstrip(".")
        devices = [{"name": (p.get("DNSName") or p.get("HostName") or "").split(".")[0], "os": p.get("OS"), "online": p.get("Online")}
                   for p in (data.get("Peer") or {}).values() if p.get("UserID") == uid]
        return {"installed": bool(self.cli()), "running": data.get("BackendState") == "Running", "state": data.get("BackendState") or (r.get("error") or "").strip()[:200],
                "ip": ip, "dns": dns, "short": dns.split(".")[0] if dns else None, "user_id": uid,
                "login": (users.get(str(uid)) or {}).get("LoginName"), "devices": devices}

    # ---- secrets ---------------------------------------------------------------------------
    def key(self):
        f = self.root / "remote.key"
        try: return f.read_text().strip()
        except FileNotFoundError: return self.rotate()

    def rotate(self):
        k = secrets.token_urlsafe(32)
        fd = os.open(self.root / "remote.key", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as f: f.write(k)
        return k

    def session(self):
        return hmac.new(self.key().encode(), b"session-v1", hashlib.sha256).hexdigest()

    def valid_session(self, value):
        return bool(value) and secrets.compare_digest(value, self.session())

    # ---- request checks (used by RemoteHandler) --------------------------------------------
    def allowed_hosts(self):
        port = self.settings["port"]; i = self.info
        return {f"{h}:{port}" for h in (i.get("ip"), i.get("dns"), i.get("short")) if h}

    def peer_ok(self, ip):
        try:
            if ipaddress.ip_address(ip) not in TAILNET_V4: return False
        except ValueError: return False
        now = time.monotonic()
        hit = self.whois_cache.get(ip)
        if hit and now - hit[0] < 60: return hit[1]
        r = self.ts("whois", "--json", ip, timeout=5)
        try: owner = (json.loads(r["output"]).get("UserProfile") or {}).get("ID") if r["ok"] else None
        except ValueError: owner = None
        ok = owner is not None and owner == self.info.get("user_id")
        self.whois_cache[ip] = (now, ok)
        return ok

    def pair_url(self):
        host = self.info.get("dns") or self.info.get("ip")
        return f"http://{host}:{self.settings['port']}/pair?key={self.key()}" if host else None

    # ---- lifecycle -------------------------------------------------------------------------
    def save(self):
        fd = os.open(self.root / "remote.json", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as f: json.dump(self.settings, f)

    def start(self):
        with self.lock:
            if self.server: return
            st = self.ts_status()
            if not st["installed"]: raise ValueError("Tailscale is not installed. Install it from tailscale.com or the App Store.")
            if not st["running"] or not st["ip"]: raise ValueError("Tailscale is not connected (" + (st["state"] or "stopped") + "). Open Tailscale on this Mac and sign in.")
            self.info = st; self.whois_cache.clear()
            try: srv = ThreadingHTTPServer((st["ip"], self.settings["port"]), self.handler_cls)
            except OSError as e: raise ValueError(f"Could not listen on {st['ip']}:{self.settings['port']}: {e.strerror or e}")
            self.server = srv; self.error = ""
            threading.Thread(target=srv.serve_forever, daemon=True).start()

    def stop(self):
        with self.lock:
            if self.server: self.server.shutdown(); self.server.server_close(); self.server = None

    def autostart(self):
        if not self.settings["enabled"]: return
        try: self.start()
        except ValueError as e: self.error = str(e)

    # ---- shared container ports ------------------------------------------------------------
    def shared_ports(self):
        r = self.ts("serve", "status", "--json")
        try: tcp = (json.loads(r["output"]) if r["ok"] and r["output"].strip() else {}).get("TCP") or {}
        except ValueError: tcp = {}
        return sorted(int(p) for p, v in tcp.items() if str(p).isdigit() and (v or {}).get("TCPForward"))

    def share(self, port, on):
        port = int(port)
        if not 1 <= port <= 65535 or port == self.settings["port"]: raise ValueError("Choose a valid container port (not the dashboard port)")
        r = self.ts("serve", "--bg", "--yes", "--tcp", str(port), f"tcp://127.0.0.1:{port}") if on else self.ts("serve", f"--tcp={port}", "off")
        if not r["ok"]: raise ValueError((r.get("error") or r.get("output") or "tailscale serve failed").strip()[:300])
        return r

    # ---- API (Mac-only) --------------------------------------------------------------------
    def status(self):
        st = self.ts_status()
        if self.server: self.info = {**self.info, **{k: st[k] for k in ("dns", "short") if st.get(k)}}
        return {"tailscale": st, "enabled": self.settings["enabled"], "listening": bool(self.server), "port": self.settings["port"],
                "error": self.error, "pair_url": self.pair_url() if self.server else None,
                "shared_ports": self.shared_ports() if st["running"] else []}

    def action(self, d):
        a = d["action"]
        if a == "remote-status":
            st = self.status()
            if d.get("_remote"): st["pair_url"] = None  # the secret link is shown on the Mac only
            return {"ok": True, **st}
        if a == "remote-enable":
            self.start(); self.settings["enabled"] = True; self.save()
            return {"ok": True, "output": "Remote access is on for your Tailscale devices."}
        if a == "remote-disable":
            self.stop(); self.settings["enabled"] = False; self.save()
            return {"ok": True, "output": "Remote access is off."}
        if a == "remote-rotate":
            self.rotate(); return {"ok": True, "output": "New pairing link created. Every paired device must pair again."}
        if a == "remote-share": return {"ok": True, "output": self.share(d["port"], True)["output"] or f"Port {d['port']} shared with your tailnet."}
        if a == "remote-unshare": return {"ok": True, "output": self.share(d["port"], False)["output"] or f"Port {d['port']} no longer shared."}
        raise ValueError("Unknown remote action")
