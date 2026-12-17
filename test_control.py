import os, unittest, tempfile, json, threading, urllib.request, urllib.error, time
from pathlib import Path
from unittest.mock import patch
import control
from advanced import Advanced
import memguard, ai, disk
class Tests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name).resolve()
        self.project=self.root/"project";self.project.mkdir();(self.project/"compose.yaml").write_text("services: {}\n")
        self.a=Advanced(control,self.root/"state")
        self.a.action({"action":"workspace-save","name":"demo","path":str(self.project)})
    def tearDown(self):self.tmp.cleanup()
    def test_workspace_persist(self):
        self.assertEqual(Advanced(control,self.root/"state").projects["demo"]["path"],str(self.project))
    def test_memory(self):
        with patch.object(control,"run",return_value={"ok":True,"output":"","error":""}) as r:
            self.a.action({"action":"memory-limit","id":"abc","mb":512,"reserve":128})
            self.assertIn("512m",r.call_args.args[0]);self.assertIn("128m",r.call_args.args[0])
        with self.assertRaises(ValueError):self.a.action({"action":"memory-limit","id":"abc","mb":8})
    def test_policy(self):
        p={"action":"workspace-policy","name":"demo","service":"api","min":1,"max":2,"high":70,"low":10,"idle_minutes":0,"enabled":True}
        self.a.action(p);self.assertTrue(self.a.projects["demo"]["policy"]["enabled"])
        with self.assertRaises(ValueError):self.a.action({**p,"min":5})
    def test_rollback(self):
        with patch.object(control,"run",return_value={"ok":True,"output":"","error":""}):
            self.a.action({"action":"workspace-config","name":"demo","content":"services: {api: {image: nginx}}\n"})
            key=self.a.overview()["checkpoints"][0]
            self.a.action({"action":"workspace-rollback","name":"demo","checkpoint":key})
        self.assertEqual((self.project/"compose.yaml").read_text(),"services: {}\n")
    def test_diagnostics(self):
        payload=[{"State":{"Status":"exited","OOMKilled":True,"ExitCode":137},"HostConfig":{"Privileged":True},"Config":{"Env":["SECRET=do-not-expose"]}}]
        with patch.object(control,"run",return_value={"ok":True,"output":json.dumps(payload),"error":""}):
            r=self.a.diagnostics({"id":"abc"})
        self.assertIn("OOM",r["output"]);self.assertNotIn("SECRET",r["output"])
        with self.assertRaises(ValueError):self.a.action({"action":"remediate","id":"abc"})
    def test_volume_validation(self):
        for v in ("../etc","foo:/etc","--bad"):
            with self.assertRaises(ValueError):self.a.volume_name(v)
    def test_http(self):
        control.ADV=self.a
        s=control.ThreadingHTTPServer(("127.0.0.1",0),control.Handler)
        threading.Thread(target=s.serve_forever,daemon=True).start()
        url="http://127.0.0.1:"+str(s.server_port)
        try:
            self.assertIn("Colima Control",urllib.request.urlopen(url).read().decode())
            js=urllib.request.urlopen(url+"/learn.js").read().decode()
            self.assertIn("const TOPICS",js);self.assertIn("const GUIDE",js)
            with self.assertRaises(urllib.error.HTTPError) as exc:urllib.request.urlopen(url+"/api/advanced")
            self.assertEqual(exc.exception.code,403)
            req=urllib.request.Request(url+"/api/advanced",headers={"X-Control-Token":control.TOKEN})
            self.assertIn("demo",json.load(urllib.request.urlopen(req))["projects"])
            req=urllib.request.Request(url+"/api/action",data=b'{"action":"workspace-read","name":"demo"}',headers={"Origin":url,"X-Control-Token":control.TOKEN,"Content-Type":"application/json"})
            self.assertEqual(json.load(urllib.request.urlopen(req))["output"],"services: {}\n")
        finally:s.shutdown();s.server_close()
    def test_job(self):
        import sys
        r=self.a.job([sys.executable,"-c","print('test job')"],5)
        for _ in range(100):
            j=self.a.jobs[r["job"]]
            if j["status"]!="running":break
            time.sleep(.025)
        self.assertEqual(j["status"],"success");self.assertIn("test job",j["lines"])
    def test_autoscale(self):
        self.a.action({"action":"workspace-policy","name":"demo","service":"api","min":1,"max":2,"high":70,"low":10,"idle_minutes":0,"enabled":True})
        with patch.object(self.a,"discover",return_value=[{"service":"api","state":"running","id":"abc"}]),patch.object(control,"run",return_value={"ok":True,"output":"90%","error":""}),patch.object(self.a,"job") as j:
            self.a.tick()
            self.assertIn("api=2",j.call_args.args[0])
PROBE_OUT="""MemTotal:        2014000 kB
MemFree:          150000 kB
MemAvailable:     300000 kB
Buffers:           10240 kB
Cached:           512000 kB
SwapTotal:             0 kB
SwapFree:              0 kB
--psi--
some avg10=12.50 avg60=3.00 avg300=1.00 total=123
full avg10=1.00 avg60=0.00 avg300=0.00 total=12
--swaps--
Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority
--df--
/dev/vda1 102400000 92160000 10240000 90% /
"""
class GuardTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.a=Advanced(control,Path(self.tmp.name)/"state");self.g=self.a.guard
    def tearDown(self):self.tmp.cleanup()
    def test_parse(self):
        vm=memguard.parse_probe(PROBE_OUT)
        self.assertEqual((vm["total_mb"],vm["available_mb"],vm["cache_mb"]),(1966,292,510))
        self.assertEqual(vm["psi"]["avg10"],12.5);self.assertEqual(vm["disk"]["percent"],90);self.assertEqual(vm["swaps"],[])
        self.assertAlmostEqual(memguard.mb("1.5GiB"),1536);self.assertAlmostEqual(memguard.mb("512kB"),.5)
    def test_cleanup_allowlist_never_volumes(self):
        cmds=self.g.cleanup_commands(["build-cache","stopped-containers"])
        self.assertEqual(cmds[0][-4:],["builder","prune","-a","-f"])
        for bad in (["volumes"],["build-cache; rm -rf /"],[]):
            with self.assertRaises(ValueError):self.g.cleanup_commands(bad)
        self.assertFalse(any("volume" in " ".join(c) for v in memguard.CLEANUP.values() for c in [v[0]]))
        with self.assertRaises(ValueError):self.a.action({"action":"memguard-clean","categories":["build-cache"]})
    def test_reclaim_pipes_fixed_script(self):
        with patch.object(control,"run",return_value={"ok":True,"output":PROBE_OUT,"error":""}) as r:
            out=self.a.action({"action":"memguard-reclaim"})
        self.assertTrue(out["ok"])
        scripts=[c.kwargs.get("input") for c in r.call_args_list]
        self.assertIn(memguard.RECLAIM,scripts)
        self.assertEqual(r.call_args_list[1].args[0][-6:],["ssh","--","sudo","sh","-s","--"])
    def test_settings_validation_and_persist(self):
        with patch.object(control,"run",return_value={"ok":True,"output":"Swap active: 1024 MiB","error":""}) as r:
            self.a.action({"action":"memguard-settings","settings":{"enabled":True,"swap_mb":1024}})
            self.assertIn("1024",r.call_args.args[0])
        self.assertTrue(Advanced(control,Path(self.tmp.name)/"state").guard.settings["enabled"])
        with self.assertRaises(ValueError):self.g.save_settings({"swap_mb":999999})
        with self.assertRaises(ValueError):self.g.save_settings({"min_available_mb":1})
    def test_tick_reclaims_and_grows(self):
        self.g.settings.update(enabled=True,auto_grow=True,min_available_mb=100,disk_clean_percent=85)
        stats=json.dumps({"ID":"abc","Name":"api","MemUsage":"490MiB / 512MiB","MemPerc":"95.70%"})
        def fake(args,timeout=30,input=None,cwd=None):
            if input is not None:return {"ok":True,"output":PROBE_OUT,"error":""}
            if "stats" in args:return {"ok":True,"output":stats,"error":""}
            if "inspect" in args:return {"ok":True,"output":str(512*1048576),"error":""}
            return {"ok":True,"output":"","error":""}
        with patch.object(control,"run",side_effect=fake) as r,patch.object(self.a,"job") as j:
            self.g.tick()
        calls=[c.args[0] for c in r.call_args_list]
        self.assertTrue(any(c.kwargs.get("input")==memguard.RECLAIM for c in r.call_args_list))
        update=[c for c in calls if "update" in c][0]
        self.assertIn("641m",update)  # 512 * 1.25 + 1, within headroom (292-100=192 -> capped at 704)
        steps=j.call_args.args[0]  # disk at 90% >= 85% -> prune build cache + dangling images
        self.assertEqual([c[-3:] for c in steps if isinstance(c,list)],[["prune","-a","-f"],["image","prune","-f"]])
        self.assertEqual(steps[-1]["input"],disk.TRIM)  # space is returned to macOS afterwards
    def test_tick_disabled_does_nothing(self):
        with patch.object(control,"run") as r:self.g.tick()
        r.assert_not_called()
    def test_multi_step_job(self):
        import sys
        r=self.a.job([[sys.executable,"-c","print('one')"],[sys.executable,"-c","import sys;sys.exit(3)"],[sys.executable,"-c","print('never')"]],5)
        for _ in range(200):
            j=self.a.jobs[r["job"]]
            if j["status"]!="running":break
            time.sleep(.025)
        self.assertEqual((j["status"],j["code"]),("failed",3));self.assertIn("one",j["lines"]);self.assertNotIn("never",j["lines"])
class GeminiTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.a=Advanced(control,Path(self.tmp.name)/"state");self.g=self.a.guard
        self.env=patch.dict("os.environ",{},clear=False);self.env.start()
        import os;os.environ.pop("GEMINI_API_KEY",None);os.environ.pop("GOOGLE_API_KEY",None)
    def tearDown(self):self.env.stop();self.tmp.cleanup()
    def test_busy_gemini_is_retried_once(self):
        import io,urllib.error
        os.environ["GEMINI_API_KEY"]="AIzaENVKEY0123456789abcdef"
        ok=io.BytesIO(json.dumps({"candidates":[{"content":{"parts":[{"text":"hi"}]}}]}).encode())
        busy=urllib.error.HTTPError("u",503,"busy",{},io.BytesIO(b'{"error":{"message":"overloaded"}}'))
        class R:
            def __enter__(s):return ok
            def __exit__(s,*a):return False
        with patch("urllib.request.urlopen",side_effect=[busy,R()]) as u,patch("time.sleep"):
            self.assertEqual(self.g.ai.generate("x"),"hi")
        self.assertEqual(u.call_count,2)
        bad=urllib.error.HTTPError("u",401,"no",{},io.BytesIO(b'{"error":{"message":"API key not valid"}}'))
        with patch("urllib.request.urlopen",side_effect=[bad]),self.assertRaises(ValueError) as e:self.g.ai.generate("x")
        self.assertIn("not valid",str(e.exception))
    def test_key_storage_private_and_hidden(self):
        import os,stat
        with self.assertRaises(ValueError):self.a.action({"action":"memguard-ai-key","key":"bad key!"})
        self.a.action({"action":"memguard-ai-key","key":"AIzaTESTKEY0123456789abcdef"})
        f=Path(self.tmp.name)/"state"/"gemini.key"
        self.assertEqual(stat.S_IMODE(f.stat().st_mode),0o600)
        st=self.a.action({"action":"memguard-ai-status"})
        self.assertTrue(st["configured"]);self.assertEqual(st["key_source"],"saved");self.assertNotIn("AIza",json.dumps(st))
        self.a.action({"action":"memguard-ai-key","key":""});self.assertFalse(f.exists())
    def test_validate_filters_unsafe_recommendations(self):
        advice={"summary":"s","risk":"extreme","findings":[{"title":"t","detail":"d"}],"recommendations":[
            {"title":"a","why":"w","action":"set_limit","container":"api","value_mb":768},
            {"title":"b","why":"w","action":"set_limit","container":"ghost","value_mb":768},
            {"title":"c","why":"w","action":"cleanup","categories":["volumes","build-cache"]},
            {"title":"d","why":"w","action":"swap","value_mb":10**9},
            {"title":"e","why":"w","action":"rm -rf"}]}
        v=ai.validate(advice,{"api"},set(memguard.CLEANUP))
        self.assertEqual(v["risk"],"medium")
        self.assertEqual([r["action"] for r in v["recommendations"]],["set_limit","none","cleanup","none"])
        self.assertEqual(v["recommendations"][2]["categories"],["build-cache"])
    def test_troubleshoot_request(self):
        import os,io
        os.environ["GEMINI_API_KEY"]="AIzaENVKEY0123456789abcdef"
        inspect=[{"Name":"/api","Config":{"Image":"api:1","Env":["SECRET=x"]},"State":{"Status":"running","OOMKilled":True,"ExitCode":137},"RestartCount":4,"HostConfig":{"Memory":512*1048576}}]
        def fake(args,timeout=30,input=None,cwd=None):
            if input is not None:return {"ok":True,"output":PROBE_OUT,"error":""}
            if "ps" in args:return {"ok":True,"output":"abc\n","error":""}
            if "inspect" in args:return {"ok":True,"output":json.dumps(inspect),"error":""}
            if "stats" in args:return {"ok":True,"output":json.dumps({"ID":"abc","Name":"api","MemUsage":"500MiB / 512MiB","MemPerc":"97%"}),"error":""}
            return {"ok":True,"output":"","error":""}
        answer={"summary":"api is OOMing","risk":"high","findings":[],"recommendations":[{"title":"Raise limit","why":"OOM","action":"set_limit","container":"api","value_mb":768}]}
        body=json.dumps({"candidates":[{"content":{"parts":[{"text":"thinking","thought":True},{"text":json.dumps(answer)}]}}]}).encode()
        class Resp(io.BytesIO):
            def __enter__(self):return self
            def __exit__(self,*a):pass
        with patch.object(control,"run",side_effect=fake),patch("urllib.request.urlopen",return_value=Resp(body)) as u:
            r=self.a.action({"action":"memguard-ai","problem":"api keeps dying"})
        req=u.call_args.args[0]
        self.assertIn("/models/gemini-3.8-flash:generateContent",req.full_url)
        self.assertEqual(req.get_header("X-goog-api-key"),"AIzaENVKEY0123456789abcdef")
        sent=req.data.decode()
        self.assertIn("api keeps dying",sent);self.assertIn("oom_killed",sent);self.assertNotIn("SECRET",sent)
        self.assertEqual(r["advice"]["recommendations"][0]["value_mb"],768);self.assertEqual(r["advice"]["risk"],"high")
    def test_no_key_is_clear_error(self):
        with self.assertRaises(ValueError) as e:self.g.ai.generate("x")
        self.assertIn("API key",str(e.exception))
class RemoteTests(unittest.TestCase):
    def setUp(self):
        import remote
        self.tmp=tempfile.TemporaryDirectory();self.state=Path(self.tmp.name)
        self.r=remote.Remote(control,self.state,control.RemoteHandler);control.REMOTE=self.r
        control.ADV=Advanced(control,self.state/"adv")
        self.r.info={"ip":"127.0.0.1","dns":"mac.tail1.ts.net","short":"mac","user_id":7}
    def tearDown(self):self.r.stop();self.tmp.cleanup()
    def serve(self):
        s=control.ThreadingHTTPServer(("127.0.0.1",0),control.RemoteHandler);self.r.settings["port"]=s.server_port
        threading.Thread(target=s.serve_forever,daemon=True).start();self.addCleanup(lambda:(s.shutdown(),s.server_close()))
        return "http://127.0.0.1:"+str(s.server_port)
    def req(self,url,data=None,headers={}):
        import http.client,urllib.parse
        u=urllib.parse.urlsplit(url);c=http.client.HTTPConnection(u.hostname,u.port,timeout=5)
        c.request("POST" if data else "GET",u.path+("?"+u.query if u.query else ""),body=data,headers=headers)
        resp=c.getresponse();body=resp.read().decode();c.close();return resp.status,dict(resp.getheaders()),body
    def test_pairing_cookie_and_mac_only_settings(self):
        url=self.serve()
        with patch.object(self.r,"peer_ok",return_value=True):
            st,_,body=self.req(url+"/");self.assertEqual(st,401);self.assertNotIn(control.TOKEN,body)
            st,_,_=self.req(url+"/app.js");self.assertEqual(st,401)  # static files need the pairing cookie too
            st,_,_=self.req(url+"/pair?key=wrong");self.assertEqual(st,403)
            st,h,_=self.req(url+"/pair?key="+self.r.key());self.assertEqual(st,303)
            cookie=h["Set-Cookie"].split(";")[0];self.assertIn("HttpOnly",h["Set-Cookie"]);self.assertIn("SameSite=Strict",h["Set-Cookie"])
            st,_,body=self.req(url+"/",headers={"Cookie":cookie});self.assertEqual(st,200);self.assertIn(control.TOKEN,body);self.assertIn('<meta name="remote" content="1">',body)
            st,_,js=self.req(url+"/app.js",headers={"Cookie":cookie});self.assertEqual(st,200);self.assertIn("openPalette",js)
            st,_,_=self.req(url+"/api/advanced",headers={"X-Control-Token":control.TOKEN});self.assertEqual(st,403)  # token alone is not enough
            st,_,_=self.req(url+"/api/advanced",headers={"X-Control-Token":control.TOKEN,"Cookie":cookie});self.assertEqual(st,200)
            post={"X-Control-Token":control.TOKEN,"Cookie":cookie,"Origin":url,"Content-Type":"application/json"}
            st,_,body=self.req(url+"/api/action",b'{"action":"remote-rotate"}',post);self.assertEqual(st,403);self.assertIn("only be changed on the Mac",body)
            with patch.object(self.r,"ts_status",return_value={"installed":True,"running":False,"state":"Stopped","ip":None,"dns":"","short":None,"user_id":7,"login":None,"devices":[]}):
                st,_,body=self.req(url+"/api/action",b'{"action":"remote-status","_remote":false}',post)
            self.assertEqual(st,200);self.assertIsNone(json.loads(body)["pair_url"])
            st,_,_=self.req(url+"/api/action",b'{"action":"remote-status"}',{**post,"Origin":"http://evil.example"});self.assertEqual(st,403)
            self.r.rotate()  # rotating the key invalidates existing sessions
            st,_,_=self.req(url+"/",headers={"Cookie":cookie});self.assertEqual(st,401)
        with patch.object(self.r,"peer_ok",return_value=False):
            st,_,_=self.req(url+"/");self.assertEqual(st,403)
    def test_host_allowlist(self):
        url=self.serve()
        with patch.object(self.r,"peer_ok",return_value=True):
            st,_,_=self.req(url+"/pair?key="+self.r.key(),headers={"Host":"attacker.example:80"});self.assertEqual(st,403)
    def test_peer_identity(self):
        self.assertFalse(self.r.peer_ok("192.168.1.20"))
        with patch.object(self.r,"ts",return_value={"ok":True,"output":json.dumps({"UserProfile":{"ID":99}}),"error":""}):
            self.assertFalse(self.r.peer_ok("100.100.1.2"))
        with patch.object(self.r,"ts",return_value={"ok":True,"output":json.dumps({"UserProfile":{"ID":7}}),"error":""}):
            self.assertTrue(self.r.peer_ok("100.100.1.3"))
    def test_start_requires_connected_tailscale(self):
        with patch.object(self.r,"ts_status",return_value={"installed":True,"running":False,"state":"Stopped","ip":None}):
            with self.assertRaises(ValueError) as e:self.r.start()
        self.assertIn("not connected",str(e.exception));self.assertIsNone(self.r.server)
    def test_share_commands(self):
        with patch.object(self.r,"ts",return_value={"ok":True,"output":"","error":""}) as t:
            self.r.share(8080,True);self.assertEqual(t.call_args.args,("serve","--bg","--yes","--tcp","8080","tcp://127.0.0.1:8080"))
            self.r.share(8080,False);self.assertEqual(t.call_args.args,("serve","--tcp=8080","off"))
            with self.assertRaises(ValueError):self.r.share(self.r.settings["port"],True)
            with self.assertRaises(ValueError):self.r.share(70000,True)
    def test_key_file_private(self):
        import stat
        self.r.key();self.assertEqual(stat.S_IMODE((self.state/"remote.key").stat().st_mode),0o600)
class SettingsTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.a=Advanced(control,Path(self.tmp.name)/"state")
    def tearDown(self):self.tmp.cleanup()
    def test_start_keeps_existing_resources(self):
        with patch.object(control,"run",return_value={"ok":True,"output":"","error":""}) as r:
            control.action({"action":"vm-start-current"})
        self.assertEqual(r.call_args.args[0],control.COLIMA+["start"])
    def test_vm_info(self):
        out=json.dumps({"name":"other","status":"Stopped"})+"\n"+json.dumps({"name":control.PROFILE,"status":"Running","arch":"aarch64","cpus":2,"memory":2147483648,"disk":107374182400,"runtime":"docker"})
        with patch.object(control,"run",return_value={"ok":True,"output":out,"error":""}):
            vm=control.action({"action":"vm-info"})["vm"]
        self.assertEqual((vm["status"],vm["cpus"],vm["memory_gib"],vm["disk_gib"]),("Running",2,2.0,100))
    def test_complete_cleanup(self):
        with self.assertRaises(ValueError):self.a.action({"action":"memguard-clean-all"})
        with patch.object(control,"run",return_value={"ok":True,"output":PROBE_OUT,"error":""}),patch.object(self.a,"job",return_value={"ok":True,"job":"x"}) as j:
            r=self.a.action({"action":"memguard-clean-all","approved":True})
        steps=j.call_args.args[0]
        self.assertEqual(len(steps),len(memguard.CLEANUP));self.assertFalse(any("volume" in st for st in steps))
        self.assertIn("Reclaimed VM memory",r["output"])
    def test_complete_cleanup_vm_down_still_cleans(self):
        with patch.object(control,"run",return_value={"ok":False,"output":"","error":"colima not running"}),patch.object(self.a,"job",return_value={"ok":True,"job":"x"}) as j:
            r=self.a.action({"action":"memguard-clean-all","approved":True})
        self.assertTrue(j.called);self.assertIn("not reclaimed",r["output"])
class EventsTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.a=Advanced(control,Path(self.tmp.name)/"state");self.e=self.a.events_watch
    def tearDown(self):self.tmp.cleanup()
    def ev(self,action,**attrs):return json.dumps({"Type":"container","Action":action,"Actor":{"Attributes":{"name":"api",**attrs}},"time":1700000000})
    def test_parse(self):
        self.assertEqual(self.e.parse(self.ev("oom"))["kind"],"oom")
        self.assertEqual(self.e.parse(self.ev("die",exitCode="1"))["kind"],"crash")
        self.assertEqual(self.e.parse(self.ev("die",exitCode="143"))["kind"],"exit")
        self.assertEqual(self.e.parse(self.ev("health_status: unhealthy"))["level"],"bad")
        self.assertIsNone(self.e.parse(json.dumps({"Type":"image","Action":"pull"})));self.assertIsNone(self.e.parse("not json"))
    def test_notification_text_is_argv_not_script(self):
        with patch("platform.system",return_value="Darwin"),patch("subprocess.run") as r:
            self.e.notify('x" & do shell script "rm -rf ~','msg')
        args=r.call_args.args[0]
        self.assertEqual(args[0],"osascript");self.assertIn('x" & do shell script "rm -rf ~',args)  # passed as data
        self.assertFalse(any("rm -rf" in a for a in args[:-2]))
    def test_auto_heal_rate_limited(self):
        self.e.settings.update(auto_heal=True,notify=False)
        with patch.object(control,"run",return_value={"ok":True,"output":"","error":""}) as r:
            for _ in range(5):self.e.handle(self.e.parse(self.ev("health_status: unhealthy")))
        self.assertEqual(sum("restart" in c.args[0] for c in r.call_args_list),1)  # cooldown blocks repeats
        self.assertFalse(self.e.heal_allowed("api",time.monotonic()+100))
        self.assertTrue(self.e.heal_allowed("api",time.monotonic()+400))
    def test_heal_off_by_default(self):
        with patch.object(control,"run") as r:self.e.handle(self.e.parse(self.ev("health_status: unhealthy")))
        r.assert_not_called()
class WorkflowTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name).resolve()
        self.a=Advanced(control,self.root/"state");self.w=self.a.workflows
        self.proj=self.root/"proj";self.proj.mkdir();(self.proj/"Dockerfile").write_text("FROM scratch\n")
    def tearDown(self):self.tmp.cleanup()
    def wf(self,*steps):return {"name":"demo","steps":list(steps)}
    def test_validation(self):
        bad=[{"type":"rm-rf"},{"type":"build","path":str(self.proj),"tag":"bad tag"},{"type":"build","path":str(self.proj),"tag":"a:b","dockerfile":"../../etc/passwd"},
             {"type":"build","path":str(self.proj),"tag":"a:b","build_args":"NOT VALID"},{"type":"git-pull","path":str(self.proj)},{"type":"wait-http","port":"x"},{"type":"test","image":"a","command":""}]
        for b in bad:
            with self.assertRaises(ValueError,msg=b):self.w.validate(self.wf(b))
        with self.assertRaises(ValueError):self.w.validate({"name":"Bad Name","steps":[{"type":"reclaim"}]})
        ok=self.w.validate(self.wf({"type":"build","path":str(self.proj),"tag":"app:1","build_args":"A=1","platform":"linux/amd64"}))
        self.assertEqual(ok["steps"][0]["build_args"],"A=1")
    def test_ops_no_shell(self):
        s=self.w.step({"type":"test","image":"app:1","command":"sh -c 'echo $HOME; rm -rf /'","mount_project":True,"path":str(self.proj)},1)
        args=self.w.ops(s)[0][1]
        self.assertEqual(args[args.index("app:1")+1:],["sh","-c","echo $HOME; rm -rf /"])  # runs inside the container only
        self.assertIn(str(self.proj)+":/workspace",args)
        r=self.w.ops(self.w.step({"type":"replace","image":"app:1","name":"web","port":"8080:80"},1))
        self.assertEqual([x[2] for x in r],[True,True,False]);self.assertIn("127.0.0.1:8080:80",r[2][1])
    def test_run_stops_at_failure_and_records_history(self):
        import sys
        self.w.items["demo"]=self.w.validate(self.wf({"type":"reclaim"},{"type":"prune-cache"},{"type":"reclaim"}))
        calls=[]
        def fake_ops(s):
            calls.append(s["type"])
            return [("cmd",[sys.executable,"-c","import sys;sys.exit(2)"],False)] if s["type"]=="prune-cache" else [("py",lambda s,out:True,s)]
        with patch.object(self.w,"ops",side_effect=fake_ops),patch.object(self.a.events_watch,"notify") as n:
            job=self.w.run("demo")["job"]
            for _ in range(200):
                if self.a.jobs[job]["status"]!="running":break
                time.sleep(.02)
        j=self.a.jobs[job]
        self.assertEqual(j["status"],"failed");self.assertEqual([s["status"] for s in j["steps"]],["success","failed","skipped"])
        self.assertEqual(calls,["reclaim","prune-cache"]);self.assertEqual(self.w.history[0]["status"],"failed");n.assert_called_once()
    def test_watch_triggers_on_change(self):
        self.w.items["demo"]={**self.w.validate(self.wf({"type":"build","path":str(self.proj),"tag":"a:1"})),"watch":True}
        with patch.object(self.w,"run") as r:
            self.w.watch_tick();r.assert_not_called()  # first scan only records
            time.sleep(.01);(self.proj/"app.py").write_text("print(1)");self.w.watch_tick()
            r.assert_called_once_with("demo","file change")
class DiskTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.a=Advanced(control,Path(self.tmp.name)/"state");self.d=self.a.disk
    def tearDown(self):self.tmp.cleanup()
    def test_clear_logs_only_hex_ids(self):
        good="a"*64
        with patch.object(control,"run",return_value={"ok":True,"output":"Cleared","error":""}) as r:
            self.d.clear_logs([good,"../../etc","b"*63,"; rm -rf /"])
        args=r.call_args.args[0];self.assertEqual(args[-1],good);self.assertNotIn("../../etc",args)
        self.assertEqual(r.call_args.kwargs["input"],disk.CLEAR_LOGS)
        with self.assertRaises(ValueError):self.d.clear_logs(["nope"])
    def test_clean_job_steps(self):
        with patch.object(self.d,"logs",return_value=[{"id":"c"*64,"bytes":10}]),patch.object(self.a,"job",return_value={"ok":True,"job":"x"}) as j:
            self.d.clean_job(["build-cache"],logs=True,trim=True,reclaim=True)
        steps=j.call_args.args[0]
        self.assertEqual(steps[0][-4:],["builder","prune","-a","-f"])
        self.assertEqual([s["input"] for s in steps[1:]],[disk.CLEAR_LOGS,memguard.RECLAIM,disk.TRIM])
        self.assertFalse(any("volume" in str(s) for s in steps))
        with self.assertRaises(ValueError):self.a.action({"action":"disk-clean","categories":["build-cache"]})
    def test_job_with_stdin_step(self):
        import sys
        r=self.a.job([{"args":[sys.executable,"-c","import sys;print(sys.stdin.read().upper())"],"input":"piped"}],5)
        for _ in range(100):
            if self.a.jobs[r["job"]]["status"]!="running":break
            time.sleep(.02)
        self.assertIn("PIPED",self.a.jobs[r["job"]]["lines"])
    def test_maintenance_runs_once_per_day(self):
        g=self.a.guard;g.settings.update(maint_hour=3,maint_level="standard")
        t=time.strptime("2026-11-28 03:10","%Y-%m-%d %H:%M")
        with patch.object(g,"reclaim",return_value={"message":"ok"}),patch.object(self.d,"clean_job") as c:
            self.assertTrue(g.maintenance_tick(t));self.assertFalse(g.maintenance_tick(t))
            self.assertFalse(g.maintenance_tick(time.strptime("2026-11-28 04:10","%Y-%m-%d %H:%M")))
        c.assert_called_once_with(["build-cache","dangling-images"],logs=False,trim=True)
class StorageTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name).resolve()
        self.a=Advanced(control,self.root/"state");self.s=self.a.storage
        self.cfg=self.root/"colima.yaml";patch.object(self.s,"config_file",return_value=self.cfg).start();self.addCleanup(patch.stopall)
    def tearDown(self):self.tmp.cleanup()
    def test_mount_parsing(self):
        self.cfg.write_text("cpu: 2\nmounts: []\nother: 1\n");self.assertEqual(self.s.mounts(),[])
        self.assertEqual(self.s.effective_mounts(),[str(Path.home())])  # Colima default = home folder
        self.cfg.write_text('mounts:\n  - location: /Users/me\n    writable: true\n  - location: "/Volumes/One Touch"\n    writable: true\n\ndiskImage: ""\n')
        self.assertEqual(self.s.mounts(),["/Users/me","/Volumes/One Touch"])
    def test_start_blocked_when_drive_unplugged(self):
        self.cfg.write_text('mounts:\n  - location: /Users/me\n  - location: "/Volumes/Gone Drive"\n')
        with self.assertRaises(ValueError) as e:self.s.ensure_ready()
        self.assertIn("Gone Drive",str(e.exception))
        control.ADV=self.a
        with patch.object(control,"run") as r:
            with self.assertRaises(ValueError):control.action({"action":"vm-start-current"})
        r.assert_not_called()  # colima start never ran
    def test_connect_keeps_home_and_restarts(self):
        self.cfg.write_text("mounts: []\n")
        drive=self.root/"drive"
        with patch.object(self.s,"drive_path",return_value=(str(drive),{"name":"Ext"})),patch.object(self.a,"job",return_value={"ok":True,"job":"x"}) as j:
            self.s.connect(str(drive))
        stop,start=j.call_args.args[0]
        self.assertEqual(stop["args"][-1],"stop")
        self.assertEqual(start["args"][start["args"].index("start")+1:],["--mount",str(Path.home())+":w","--mount",str(drive)+":w"])
        self.assertTrue((drive/"Colima"/"volumes").is_dir() and (drive/"Colima"/"models").is_dir())
    def test_eject_stops_docker_first(self):
        with patch("os.path.ismount",return_value=True),patch.object(self.a,"job",return_value={"ok":True,"job":"x"}) as j:
            self.s.safe_eject("/Volumes/One Touch")
        steps=[x["args"] for x in j.call_args.args[0]]
        self.assertEqual(steps[0][-1],"stop");self.assertEqual(steps[1],["diskutil","eject","/Volumes/One Touch"])
        with self.assertRaises(ValueError):self.s.safe_eject("/etc")
    def test_external_volume_create(self):
        drive=self.root/"drive";self.cfg.write_text(f"mounts:\n  - location: {drive}\n")
        with patch.object(self.s,"drive_path",return_value=(str(drive),{"name":"Ext"})),patch.object(control,"run",side_effect=[{"ok":False,"output":"","error":"no such volume"},{"ok":True,"output":"","error":""}]) as r:
            out=self.s.create_volume("postgres-data",str(drive))
        args=r.call_args.args[0]
        self.assertIn(f"device={drive}/Colima/volumes/postgres-data",args);self.assertIn("o=bind",args);self.assertIn("internal SSD",out["output"])
        with self.assertRaises(ValueError):self.s.create_volume("../evil",str(drive))
    def test_users_of_drive(self):
        vols=json.dumps([{"Name":"datasets","Options":{"device":"/Volumes/X/Colima/volumes/datasets"}},{"Name":"pg","Options":None}])
        cont=json.dumps([{"Name":"/trainer","Mounts":[{"Type":"volume","Name":"datasets"}]},{"Name":"/db","Mounts":[{"Type":"volume","Name":"pg"}]},{"Name":"/notebook","Mounts":[{"Type":"bind","Source":"/Volumes/X/models"}]}])
        def fake(args,timeout=30,input=None,cwd=None):
            if args[-2:]==["volume","ls"] or "ls" in args and "volume" in args:return {"ok":True,"output":'{"Name":"datasets"}\n{"Name":"pg"}',"error":""}
            if "volume" in args and "inspect" in args:return {"ok":True,"output":vols,"error":""}
            if "ps" in args:return {"ok":True,"output":"a1\nb2\nc3","error":""}
            return {"ok":True,"output":cont,"error":""}
        with patch.object(control,"run",side_effect=fake):
            self.assertEqual(self.s.users_of("/Volumes/X"),["trainer","notebook"])
    def test_backups_go_to_drive(self):
        drive=self.root/"drive";(drive).mkdir()
        with patch.object(self.s,"drive_path",return_value=(str(drive),{"name":"Ext"})):self.s.set_backup_dir(str(drive))
        self.assertEqual(self.s.backup_dir(),drive/"Colima"/"backups")
        self.assertEqual(Storage_reload(self.a).backup_dir(),drive/"Colima"/"backups")  # persisted
    def test_run_with_volume_validation(self):
        with patch.object(control,"run",return_value={"ok":True,"output":"","error":""}) as r:
            control.action({"action":"run","id":"alpine","name":"x","volume":"datasets","target":"/data"})
        self.assertIn("datasets:/data",r.call_args.args[0])
        for bad in ({"volume":"x;rm"},{"volume":"ok","target":"/../etc"},{"volume":"ok","target":"relative"}):
            with self.assertRaises(ValueError):control.action({"action":"run","id":"alpine","name":"x",**bad})
class EngineTests(unittest.TestCase):
    """Docker's disk on an external drive: move, guard, unplug handling and resume."""
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name).resolve()
        self.a=Advanced(control,self.root/"state");self.s=self.a.storage
        self.lima=self.root/"_lima";(self.lima/"_disks"/"colima").mkdir(parents=True)
        with open(self.lima/"_disks"/"colima"/"datadisk","wb") as f:f.truncate(100<<30)  # sparse, like Colima's
        patch.object(self.a.events_watch,"notify").start()
        patch.object(self.s,"lima",return_value=self.lima).start()
        self.cfg=self.root/"colima.yaml";self.cfg.write_text("mounts: []\n");patch.object(self.s,"config_file",return_value=self.cfg).start()
        self.addCleanup(patch.stopall)
    def tearDown(self):self.tmp.cleanup()
    def apfs(self,**kw):return {"name":"Docker","fs":"APFS","fs_type":"apfs","free":200<<30,"total":250<<30,**kw}
    def test_move_refuses_exfat_and_builds_safe_steps(self):
        with patch.object(self.s,"drive_path",return_value=("/Volumes/T",self.apfs(fs="ExFAT",fs_type="exfat"))):
            with self.assertRaises(ValueError) as e:self.s.move_engine("/Volumes/T")
        self.assertIn("APFS",str(e.exception))
        with patch.object(self.s,"drive_path",return_value=("/Volumes/Docker",self.apfs())),patch.object(self.s,"drive_uuid",return_value="U"),patch.object(self.a,"job",return_value={"ok":True,"job":"j"}) as j:
            self.s.move_engine("/Volumes/Docker",200)
        steps=[x["args"] for x in j.call_args.args[0]]
        self.assertEqual(steps[0][-1],"stop")
        self.assertEqual(steps[1][-3:],["out",str(self.lima/"_disks"/"colima"),"/Volumes/Docker/Colima/engine/colima"])
        self.assertEqual(steps[2][-2:],["--disk","200"])
        self.assertIn("resize2fs",j.call_args.args[0][3]["input"])  # filesystem grown to the new size
        self.assertIn("info",steps[4]);self.assertEqual(steps[5][-2],"finish")  # old copy deleted only after Docker answered
        with patch.object(self.s,"drive_path",return_value=("/Volumes/Docker",self.apfs())):
            with self.assertRaises(ValueError):self.s.move_engine("/Volumes/Docker",1)  # cannot shrink
    def link_external(self,target):
        d=self.lima/"_disks"/"colima";d.rename(self.root/"moved");d.symlink_to(target)
    def test_engine_offline_blocks_start(self):
        self.link_external("/Volumes/NoSuchDrive/Colima/engine/colima")
        e=self.s.engine();self.assertEqual((e["location"],e["drive"],e["online"]),("external","/Volumes/NoSuchDrive",False))
        with self.assertRaises(ValueError) as x:self.s.ensure_ready()
        self.assertIn("NoSuchDrive",str(x.exception))
    def test_eject_guard_refuses_and_stops_docker(self):
        with patch.object(self.s,"watched",return_value={"/Volumes/Docker"}),patch.object(self.s,"vm_running",return_value=123),patch.object(self.s,"safe_eject") as ej:
            msg=self.s.approve_unmount("/Volumes/Docker")
            for _ in range(50):
                if ej.called:break
                time.sleep(.02)
            self.assertIn("stopping Docker",msg);ej.assert_called_once_with("/Volumes/Docker")
            self.assertIsNone(self.s.approve_unmount("/Volumes/Other"))
        with patch.object(self.s,"watched",return_value={"/Volumes/Docker"}),patch.object(self.s,"vm_running",return_value=None):
            self.assertIsNone(self.s.approve_unmount("/Volumes/Docker"))  # Docker stopped: eject allowed
    def test_unplug_holds_state_and_resume_checks_disk(self):
        self.s.settings["last_running"]=["api","db"]
        with patch.object(self.s,"engine_drive",return_value="/Volumes/Docker"),patch.object(self.s,"vm_running",return_value=1),patch.object(control,"run",return_value={"ok":True,"output":"","error":""}) as r:
            self.s.on_gone("/Volumes/Docker")
        self.assertIn("--force",r.call_args.args[0])
        saved=Storage_reload(self.a).settings["resume"]  # persisted on the Mac
        self.assertEqual((saved["containers"],saved["engine"]),(["api","db"],True))
        with patch("os.path.ismount",return_value=True),patch.object(self.a,"job",return_value={"ok":True,"job":"none"}) as j:
            self.s.resume()
        steps=j.call_args.args[0]
        self.assertTrue(steps[0]["optional"]);self.assertEqual(steps[1]["args"][-1],"start")
        self.assertIn("e2fsck",steps[2]["input"])
        self.assertEqual([x["args"][-1] for x in steps[3:]],["api","db"]);self.assertTrue(all(x["optional"] for x in steps[3:]))
        self.assertIsNone(self.s.settings["resume"])
    def test_clean_eject_is_not_an_unplug(self):
        with patch.object(self.s,"vm_running",return_value=None),patch.object(control,"run") as r:self.s.on_gone("/Volumes/Docker")
        r.assert_not_called();self.assertIsNone(self.s.settings["resume"])  # Docker was already stopped: nothing to hold
    def test_watcher_detects_unplug_and_return(self):
        state={"m":True}
        with patch.object(self.s,"watched",return_value={"/Volumes/Docker"}),patch("os.path.ismount",side_effect=lambda p:state["m"]),patch.object(self.s,"on_gone") as g,patch.object(self.s,"resume") as rs,patch("time.sleep"):
            self.s.watch_once();state["m"]=False;self.s.watch_once();g.assert_called_once()
            self.s.settings["resume"]={"drive":"/Volumes/Docker","name":"Docker"};state["m"]=True;self.s.watch_once();rs.assert_called_once()
    def test_optional_job_steps_continue(self):
        r=self.a.job([{"args":["false"],"optional":True},["true"]]);j=self.a.jobs[r["job"]]
        while j["status"]=="running":time.sleep(.05)
        self.assertEqual(j["status"],"success")
        r=self.a.job([["false"],["true"]]);j=self.a.jobs[r["job"]]
        while j["status"]=="running":time.sleep(.05)
        self.assertEqual(j["status"],"failed")
    def test_sparse_copy_verifies(self):
        import diskmove
        src=self.root/"src";src.mkdir()
        with open(src/"datadisk","wb") as f:f.truncate(64<<20);f.seek(5<<20);f.write(b"data"*1000)
        (src/"in_use_by").symlink_to("/x")
        with patch("builtins.print"):diskmove.copy_tree(src,self.root/"dst")
        self.assertEqual((self.root/"dst"/"datadisk").read_bytes(),(src/"datadisk").read_bytes())
        self.assertLess((self.root/"dst"/"datadisk").stat().st_blocks*512,8<<20)  # stayed sparse
        self.assertEqual(os.readlink(self.root/"dst"/"in_use_by"),"/x")
        with self.assertRaises(SystemExit):diskmove.main(["x","drop","/Users/me/important"])
class KubeTests(unittest.TestCase):
    """k3d clusters: safe arguments, validation and no surprise context switches."""
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.a=Advanced(control,Path(self.tmp.name)/"state");self.k=self.a.kube
        patch.object(self.k,"tool",side_effect=lambda n:"/opt/homebrew/bin/"+n).start();self.addCleanup(patch.stopall)
    def tearDown(self):self.tmp.cleanup()
    def test_create_binds_to_localhost_and_keeps_context(self):
        with patch.object(self.k,"clusters",return_value=[]),patch.object(self.k,"registry",return_value=None),patch.object(self.a,"job",return_value={"ok":True,"job":"j"}) as j:
            self.k.create({"name":"dev","servers":1,"agents":2,"ports":["8080:80"],"registry":True,"no_traefik":True,"memory":"1g"})
        steps=[s["args"] for s in j.call_args.args[0]]
        self.assertEqual(steps[0][1:4],["registry","create","registry.localhost"]);self.assertIn("127.0.0.1:5050",steps[0])
        args=steps[1];self.assertEqual(args[1:4],["cluster","create","dev"])
        self.assertTrue(args[args.index("--api-port")+1].startswith("127.0.0.1:"))
        self.assertIn("--kubeconfig-switch-context=false",args)  # current kubectl context untouched by default
        self.assertIn("127.0.0.1:8080:80@loadbalancer",args);self.assertIn("--disable=traefik@server:*",args)
        self.assertIn("k3d-registry.localhost:5050",args);self.assertEqual(args[args.index("--servers-memory")+1],"1g")
        self.assertTrue(all("DOCKER_HOST" in s["env"] for s in j.call_args.args[0]))  # talks to Colima's Docker
    def test_create_validation(self):
        with patch.object(self.k,"clusters",return_value=[{"name":"dev"}]):
            for bad in ({"name":"Dev"},{"name":"x;rm"},{"name":"dev"},{"name":"ok","servers":9},{"name":"ok","ports":["80"]},{"name":"ok","ports":["8080:99999"]},{"name":"ok","image":"evil/k3s:latest"},{"name":"ok","memory":"lots"}):
                with self.assertRaises(ValueError,msg=str(bad)):self.k.create(bad)
    def test_apply_uses_stdin_and_dry_run(self):
        with patch.object(self.k,"run",return_value={"ok":True,"output":"deployment.apps/hello created","error":""}) as r:
            self.k.apply("dev","kind: Pod",dry_run=True)
        args=r.call_args.args[0];self.assertEqual(args[1:3],["--context","k3d-dev"]);self.assertIn("--dry-run=server",args)
        self.assertEqual(r.call_args.args[2],"kind: Pod")
        with self.assertRaises(ValueError):self.k.apply("dev","   ")
    def test_object_names_validated(self):
        for call in (lambda:self.k.logs("dev","kube system","p"),lambda:self.k.delete_pod("dev","default","../x"),lambda:self.k.restart("dev","default","job","x"),lambda:self.k.scale("dev","default","x",99),lambda:self.k.use("bad name")):
            with self.assertRaises(ValueError):call()
    def test_cluster_list_parsing(self):
        data=[{"name":"dev","serversCount":1,"serversRunning":1,"agentsCount":2,"agentsRunning":2,"nodes":[
            {"name":"k3d-dev-server-0","role":"server","serverOpts":{"kubeAPI":{"Binding":{"HostIp":"127.0.0.1","HostPort":"6551"}}}},
            {"name":"k3d-dev-serverlb","role":"loadbalancer","portMappings":{"6443/tcp":[{"HostPort":"6551"}],"80/tcp":[{"HostIp":"127.0.0.1","HostPort":"8080"}]}}]}]
        with patch.object(self.k,"run",side_effect=[{"ok":True,"output":json.dumps(data),"error":""},{"ok":True,"output":"minikube\nk3d-dev\n","error":""}]):
            c=self.k.clusters()[0]
        self.assertTrue(c["ready"])
        self.assertEqual((c["context"],c["api"],c["ports"],c["running"]),("k3d-dev","127.0.0.1:6551",["8080→80"],True))
    def test_missing_tools_explained(self):
        with patch.object(self.k,"tool",return_value=None):
            st=self.k.status();self.assertIsNone(st["k3d"])
            with self.assertRaises(ValueError) as e:self.k.create({"name":"dev"})
        self.assertIn("brew install k3d",str(e.exception))
class FlociTests(unittest.TestCase):
    """Practice clouds: private ports, Colima's Docker, keep-data and recreate rules."""
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.a=Advanced(control,Path(self.tmp.name)/"state");self.f=self.a.floci
        patch.object(self.f,"cli",return_value="/opt/homebrew/bin/floci").start();self.addCleanup(patch.stopall)
    def tearDown(self):self.tmp.cleanup()
    @staticmethod
    def info(running=True,host="127.0.0.1",persist=False,vol="floci-aws-data"):
        return {"State":{"Running":running},"HostConfig":{"PortBindings":{"4566/tcp":[{"HostIp":host,"HostPort":"4566"}]}},
                "Config":{"Env":["FLOCI_STORAGE_MODE=persistent"] if persist else []},"Mounts":[{"Type":"volume","Name":vol,"Destination":"/app/data"}]}
    def steps(self,j):return [s["args"] for s in j.call_args.args[0]]
    def test_new_container_is_private_and_uses_colima(self):
        with patch.object(self.f,"inspect",return_value=None),patch.object(self.a.c,"run",return_value={"ok":False}),patch.object(self.a,"job",return_value={"ok":True}) as j:
            self.f.start("aws")
        st=self.steps(j);self.assertEqual(st[0][-2:],["pull","floci/floci:latest"])
        run=st[1];self.assertIn("127.0.0.1:4566:4566",run);self.assertIn("floci-aws-data:/app/data",run);self.assertNotIn("FLOCI_STORAGE_MODE=persistent",run)
        self.assertEqual(st[2][1:3],["aws","wait"])
        env=j.call_args.args[0][0]["env"];self.assertNotIn("DOCKER_HOST",env);self.assertEqual(env["DOCKER_CONTEXT"],control.CONTEXT)  # floci would mount a Mac socket path
    def test_open_container_is_recreated_keeping_its_volume(self):
        with patch.object(self.f,"inspect",return_value=self.info(host="",vol="abc123")),patch.object(self.a,"job",return_value={"ok":True}) as j:
            self.f.start("aws")
        st=self.steps(j);self.assertEqual(st[0][-3:],["rm","-f","floci"]);self.assertIn("abc123:/app/data",st[1]);self.assertIn("127.0.0.1:4566:4566",st[1])
    def test_running_private_container_is_left_alone(self):
        with patch.object(self.f,"inspect",return_value=self.info()),patch.object(self.a,"job") as j:
            r=self.f.start("aws")
        j.assert_not_called();self.assertIn("already running",r["output"])
    def test_keep_data_adds_persistent_mode_and_recreates(self):
        with patch.object(self.f,"inspect",return_value=self.info()),patch.object(self.a,"job",return_value={"ok":True}) as j:
            self.f.set_persist("aws",True)
        st=self.steps(j);self.assertEqual(st[0][-3:],["rm","-f","floci"]);self.assertIn("FLOCI_STORAGE_MODE=persistent",st[1])
        self.assertTrue(self.a.floci.wants_persist("aws"));self.assertTrue(Advanced(control,Path(self.tmp.name)/"state").floci.wants_persist("aws"))  # saved
    def test_stopped_private_container_just_starts(self):
        with patch.object(self.f,"inspect",return_value=self.info(running=False)),patch.object(self.a,"job",return_value={"ok":True}) as j:
            self.f.start("gcp")
        self.assertEqual(self.steps(j)[0][-2:],["start","floci-gcp"])
    def test_validation_and_reset(self):
        for bad in ("oci","aws;rm",None,"../x"):
            with self.assertRaises(ValueError):self.f.start(bad)
        with patch.object(self.f,"run",return_value={"ok":True,"output":"reset","error":""}) as r:self.f.reset("az")
        self.assertEqual(r.call_args.args[0][1:],["az","reset","--yes"])
def Storage_reload(adv):
    from storage import Storage
    return Storage(adv)
if __name__=="__main__":unittest.main()
