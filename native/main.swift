import AppKit
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var process: Process?
    var status: NSStatusItem!
    var localURL: URL?
    var buffer = ""
    func applicationDidFinishLaunching(_ notification: Notification) {
        window = NSWindow(contentRect: NSRect(x:0,y:0,width:1180,height:790), styleMask:[.titled,.closable,.miniaturizable,.resizable], backing:.buffered,defer:false)
        window.title = "Colima Control"; window.center(); window.isReleasedWhenClosed = false
        web = WKWebView(frame:window.contentView!.bounds)
        web.autoresizingMask = [.width,.height]; web.navigationDelegate = self; web.uiDelegate = self
        window.contentView = web
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        status = NSStatusBar.system.statusItem(withLength:NSStatusItem.variableLength)
        if let img = NSImage(systemSymbolName: "shippingbox.fill", accessibilityDescription: "Colima Control") {
            img.isTemplate = true; status.button?.image = img   // monochrome, adapts to light/dark menu bar
        } else { status.button?.title = "Colima" }
        status.button?.toolTip = "Colima Control"
        let menu = NSMenu()
        menu.addItem(NSMenuItem(title:"Open dashboard",action:#selector(showWindow),keyEquivalent:""))
        menu.addItem(NSMenuItem(title:"Start VM",action:#selector(startVM),keyEquivalent:""))
        menu.addItem(NSMenuItem(title:"Stop VM",action:#selector(stopVM),keyEquivalent:""))
        menu.addItem(NSMenuItem(title:"Quit dashboard (keep VM running)",action:#selector(quit),keyEquivalent:"q"))
        status.menu = menu
        start()
    }
    @objc func showWindow(){window.makeKeyAndOrderFront(nil);NSApp.activate(ignoringOtherApps:true)}
    @objc func startVM(){showWindow();web.evaluateJavaScript("act('vm-start-current')")}
    @objc func stopVM(){showWindow();web.evaluateJavaScript("act('vm-stop',{},'Stop Colima and its running workloads?')")}
    @objc func quit(){NSApp.terminate(nil)}
    func start(){
        guard let base = Bundle.main.resourceURL else {return}
        let p = Process()
        p.executableURL=URL(fileURLWithPath:"/usr/bin/env")
        p.arguments=["python3",base.appendingPathComponent("control.py").path]
        var env=ProcessInfo.processInfo.environment
        env["PATH"]="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        env["NO_BROWSER"]="1";env["PYTHONDONTWRITEBYTECODE"]="1";p.environment=env
        let pipe=Pipe();p.standardOutput=pipe;p.standardError=FileHandle.standardError
        pipe.fileHandleForReading.readabilityHandler={ [weak self] h in
            let data=h.availableData
            if data.isEmpty {h.readabilityHandler=nil;return}
            let t=String(decoding:data,as:UTF8.self)
            DispatchQueue.main.async {
                guard let self=self else{return}
                self.buffer += t
                if let line=self.buffer.split(separator:"\n").first(where:{$0.hasPrefix("Colima Control: ")}),
                   let url=URL(string:line.replacingOccurrences(of:"Colima Control: ",with:"")),
                   url.host=="127.0.0.1", self.localURL==nil {
                    self.localURL=url;self.web.load(URLRequest(url:url))
                }
            }
        }
        p.terminationHandler={ [weak self] p in DispatchQueue.main.async {
            guard let self=self else{return}
            self.web.loadHTMLString("<h2>Local backend stopped</h2><p>Quit and reopen. Verify Python 3 is installed.</p>",baseURL:nil)
        }}
        do{try p.run();process=p}catch{web.loadHTMLString("<h2>Could not launch Python backend</h2>",baseURL:nil)}
    }
    func webView(_ webView: WKWebView,decidePolicyFor navigationAction: WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void){
        guard let url=navigationAction.request.url else {decisionHandler(.cancel);return}
        if url.scheme=="about" || (url.host=="127.0.0.1" && url.port==localURL?.port){decisionHandler(.allow)}
        else{if ["http","https"].contains(url.scheme ?? ""){NSWorkspace.shared.open(url)};decisionHandler(.cancel)}
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool)->Void) {
        let alert=NSAlert();alert.messageText=message;alert.addButton(withTitle:"Confirm");alert.addButton(withTitle:"Cancel")
        completionHandler(alert.runModal() == .alertFirstButtonReturn)
    }
    func applicationWillTerminate(_ notification:Notification){if let p=process,p.isRunning{p.terminate()}}
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool{return false}
}
let app=NSApplication.shared
let delegate=AppDelegate()
app.delegate=delegate
app.setActivationPolicy(.regular)
app.run()
