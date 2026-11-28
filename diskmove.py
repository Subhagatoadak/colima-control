#!/usr/bin/env python3
"""Move Colima's Docker data disk between the internal SSD and an external drive.

Run as a job step (so its output streams into the dashboard):
  diskmove.py out  <internal_dir> <external_dir>   copy + verify, then put a symlink in place of the internal folder
  diskmove.py back <internal_dir> <external_dir>   copy + verify back to the SSD, replacing the symlink
  diskmove.py finish <internal_dir>                delete the old internal copy kept during a move out
  diskmove.py undo <internal_dir>                  undo a move out whose Docker start failed
  diskmove.py drop <external_dir>                  delete the external copy after a successful move back

Copies are sparse-aware (only allocated blocks are read and written) and verified with SHA-256 before
anything is switched. Nothing is deleted until Docker has started from the new copy.
"""
import hashlib, os, re, shutil, sys, time
from pathlib import Path

OLD = ".internal-old"
INCOMING = ".incoming"
CHUNK = 8 << 20
INTERNAL_RE = re.compile(r".*/_lima/_disks/[A-Za-z0-9_.-]+")
EXTERNAL_RE = re.compile(r"/Volumes/[^/\0]+/Colima/engine/[A-Za-z0-9_.-]+")


def say(msg): print(msg, flush=True)


def check(path, rx, what):
    p = str(path)
    if not rx.fullmatch(p): raise SystemExit(f"Refusing: {p} is not a {what} disk folder")
    return Path(p)


def extents(fd, size):
    """Yield (start, end) of allocated data regions; falls back to the whole file without SEEK_DATA."""
    if not hasattr(os, "SEEK_DATA"):
        yield 0, size; return
    pos = 0
    while pos < size:
        try: start = os.lseek(fd, pos, os.SEEK_DATA)
        except OSError: return  # ENXIO: no more data
        end = os.lseek(fd, start, os.SEEK_HOLE)
        yield start, min(end, size)
        pos = end


def copy_file(src, dst, progress):
    size = src.stat().st_size
    h = hashlib.sha256()
    with open(src, "rb", buffering=0) as fi, open(dst, "wb", buffering=0) as fo:
        os.ftruncate(fo.fileno(), size)  # holes stay holes
        for start, end in extents(fi.fileno(), size):
            fi.seek(start); fo.seek(start); pos = start
            h.update(f"{start}-{end};".encode())
            while pos < end:
                buf = fi.read(min(CHUNK, end - pos))
                if not buf: break
                if buf.count(0) != len(buf): fo.write(buf)  # all-zero chunks stay sparse
                else: fo.seek(len(buf), 1)
                h.update(buf)
                pos += len(buf); progress(len(buf))
        os.fsync(fo.fileno())
    shutil.copystat(src, dst)
    return h.hexdigest()


def hash_like(src_extents_from, path):
    """Hash `path` over the data regions of `src_extents_from` so source and copy hash identically."""
    size = path.stat().st_size
    h = hashlib.sha256()
    with open(src_extents_from, "rb", buffering=0) as fe, open(path, "rb", buffering=0) as f:
        for start, end in extents(fe.fileno(), src_extents_from.stat().st_size):
            f.seek(start); pos = start
            h.update(f"{start}-{end};".encode())
            while pos < end:
                buf = f.read(min(CHUNK, end - pos))
                if not buf: break
                h.update(buf)
                pos += len(buf)
    return h.hexdigest(), size


def prepare(folder, wait=180):
    """First access to a removable drive can block on a macOS permission prompt; never hang silently on it."""
    say("Preparing the drive. If macOS asks whether Colima Control may access files on a removable volume, click Allow.")
    import threading
    err = []
    def mk():
        try: Path(folder).mkdir(parents=True, exist_ok=True)
        except OSError as e: err.append(e)
    t = threading.Thread(target=mk, daemon=True); t.start(); t.join(wait)
    if t.is_alive(): say("No access to the drive after 3 minutes (the macOS prompt was not answered). Nothing was changed."); os._exit(1)
    if err: raise SystemExit(f"No access to the drive ({err[0].strerror}). Allow Colima Control under System Settings → Privacy & Security → Files & Folders → Removable Volumes. Nothing was changed.")


def allocated(folder):
    return sum(p.lstat().st_blocks * 512 for p in Path(folder).iterdir() if p.is_file() and not p.is_symlink())


def copy_tree(src, dst):
    """Copy a disk folder (regular files + symlinks) and verify every file."""
    src, dst = Path(src).resolve(), Path(dst)
    total = allocated(src) or 1
    prepare(dst.parent)
    free = shutil.disk_usage(dst.parent).free
    if free < total + (2 << 30): raise SystemExit(f"Not enough space: need {total/2**30:.1f} GB plus 2 GB headroom, {free/2**30:.1f} GB free")
    if dst.exists(): shutil.rmtree(dst)
    dst.mkdir(parents=True)
    done, last = 0, 0.0
    def progress(n):
        nonlocal done, last
        done += n
        if time.monotonic() - last > 2:
            last = time.monotonic(); say(f"  copied {done/2**30:.2f} of {total/2**30:.2f} GB ({min(100, done*100//total)}%)")
    say(f"Copying {total/2**30:.2f} GB of disk data to {dst}")
    t0 = time.monotonic()
    for p in sorted(src.iterdir()):
        if p.is_symlink(): os.symlink(os.readlink(p), dst / p.name); continue
        if not p.is_file(): continue
        digest = copy_file(p, dst / p.name, progress)
        check_digest, size = hash_like(p, dst / p.name)
        if check_digest != digest or size != p.stat().st_size: raise SystemExit(f"Verification FAILED for {p.name}; nothing was switched")
        say(f"  verified {p.name} (sha256 {digest[:16]}…)")
    fd = os.open(dst, os.O_RDONLY); os.fsync(fd); os.close(fd)
    say(f"Copy verified in {time.monotonic()-t0:.0f}s")


def main(argv):
    if len(argv) < 2: raise SystemExit(__doc__)
    cmd = argv[1]
    if cmd == "out":
        internal, external = check(argv[2], INTERNAL_RE, "Colima"), check(argv[3], EXTERNAL_RE, "external")
        if internal.is_symlink(): raise SystemExit("Docker's disk is already on an external drive")
        old = Path(str(internal) + OLD)
        if old.exists(): raise SystemExit(f"A previous move left {old}; undo or finish it first")
        tmp = Path(str(external) + ".partial")
        copy_tree(internal, tmp)
        if external.exists(): shutil.rmtree(external)
        tmp.rename(external)
        internal.rename(old); os.symlink(external, internal)
        say(f"Switched: {internal} → {external} (old copy kept until Docker starts)")
    elif cmd == "back":
        internal, external = check(argv[2], INTERNAL_RE, "Colima"), check(argv[3], EXTERNAL_RE, "external")
        if not internal.is_symlink(): raise SystemExit("Docker's disk is already on the internal SSD")
        incoming = Path(str(internal) + INCOMING)
        copy_tree(external, incoming)
        internal.unlink(); incoming.rename(internal)
        say(f"Switched back: {internal} is on the internal SSD again (external copy kept until Docker starts)")
    elif cmd == "finish":
        old = Path(str(check(argv[2], INTERNAL_RE, "Colima")) + OLD)
        if old.exists(): shutil.rmtree(old); say(f"Removed the old internal copy ({old})")
        else: say("No old internal copy to remove")
    elif cmd == "undo":
        internal = check(argv[2], INTERNAL_RE, "Colima"); old = Path(str(internal) + OLD)
        if not old.exists(): raise SystemExit("Nothing to undo")
        if internal.is_symlink(): internal.unlink()
        old.rename(internal); say("Restored the internal disk; the copy on the drive is left in place")
    elif cmd == "drop":
        external = check(argv[2], EXTERNAL_RE, "external")
        if external.exists(): shutil.rmtree(external); say(f"Removed the copy on the drive ({external})")
    else: raise SystemExit("Unknown command")


if __name__ == "__main__":
    main(sys.argv)
