"""Refuse Finder/diskutil ejects of a drive Docker is using, so Docker can be stopped cleanly first.

Uses macOS DiskArbitration's unmount-approval callback via ctypes (no extra dependencies). The decider is
called with the volume path (e.g. "/Volumes/Docker") and returns a message to refuse, or None to allow.
A forced unmount or pulling the cable cannot be refused; Storage's watcher handles those.
"""
import ctypes, platform, threading

DA_PATH = "/System/Library/Frameworks/DiskArbitration.framework/DiskArbitration"
CF_PATH = "/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation"
kDAReturnBusy = ctypes.c_int(0xF8DA0002).value  # err_local | err_local_diskarbitration | 0x02
UTF8 = 0x08000100
CALLBACK = ctypes.CFUNCTYPE(ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p)


class DiskGuard:
    def __init__(self, decider, log=print):
        self.decider, self.log, self.running = decider, log, False

    def start(self):
        if platform.system() != "Darwin" or self.running: return False
        try:
            da, cf = ctypes.cdll.LoadLibrary(DA_PATH), ctypes.cdll.LoadLibrary(CF_PATH)
        except OSError as e:
            self.log(f"Eject guard unavailable: {e}"); return False
        V = ctypes.c_void_p
        da.DASessionCreate.restype = V; da.DASessionCreate.argtypes = [V]
        da.DARegisterDiskUnmountApprovalCallback.argtypes = [V, V, CALLBACK, V]
        da.DASessionScheduleWithRunLoop.argtypes = [V, V, V]
        da.DADiskCopyDescription.restype = V; da.DADiskCopyDescription.argtypes = [V]
        da.DADissenterCreate.restype = V; da.DADissenterCreate.argtypes = [V, ctypes.c_int, V]
        cf.CFRunLoopGetCurrent.restype = V
        cf.CFRunLoopRun.restype = None
        cf.CFDictionaryGetValue.restype = V; cf.CFDictionaryGetValue.argtypes = [V, V]
        cf.CFURLGetFileSystemRepresentation.restype = ctypes.c_bool
        cf.CFURLGetFileSystemRepresentation.argtypes = [V, ctypes.c_bool, ctypes.c_char_p, ctypes.c_long]
        cf.CFStringCreateWithCString.restype = V; cf.CFStringCreateWithCString.argtypes = [V, ctypes.c_char_p, ctypes.c_uint32]
        cf.CFRelease.argtypes = [V]
        path_key = V.in_dll(da, "kDADiskDescriptionVolumePathKey")
        mode = V.in_dll(cf, "kCFRunLoopDefaultMode")

        def approve(disk, _ctx):
            try:
                desc = da.DADiskCopyDescription(disk)
                if not desc: return None
                try:
                    url = cf.CFDictionaryGetValue(desc, path_key)
                    buf = ctypes.create_string_buffer(1024)
                    if not url or not cf.CFURLGetFileSystemRepresentation(url, True, buf, 1024): return None
                    path = buf.value.decode("utf-8", "replace").rstrip("/") or "/"
                finally:
                    cf.CFRelease(desc)
                msg = self.decider(path)
                if not msg: return None
                return da.DADissenterCreate(None, kDAReturnBusy, cf.CFStringCreateWithCString(None, msg.encode()[:500], UTF8))
            except Exception as e:  # never break ejects because of a bug here
                self.log(f"Eject guard error: {e}"); return None

        self._cb = CALLBACK(approve)  # keep a reference for the lifetime of the process
        ready = threading.Event()

        def loop():
            session = da.DASessionCreate(None)
            da.DARegisterDiskUnmountApprovalCallback(session, None, self._cb, None)
            da.DASessionScheduleWithRunLoop(session, cf.CFRunLoopGetCurrent(), mode)
            self._session = session; ready.set()
            cf.CFRunLoopRun()

        threading.Thread(target=loop, daemon=True, name="eject-guard").start()
        self.running = ready.wait(5)
        return self.running
