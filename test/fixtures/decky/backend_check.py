"""Checks decky/main.py without Decky: run by test/core/deckyPlugin.test.js with the plugin folder."""
import asyncio
import importlib.util
import stat
import sys
import tempfile
from pathlib import Path
from types import SimpleNamespace

spec = importlib.util.spec_from_file_location("aw_decky_main", Path(sys.argv[1]) / "main.py")
main = importlib.util.module_from_spec(spec)
spec.loader.exec_module(main)

UID = 1000


def info(kind, uid=UID, mode=0o700, size=100):
    kinds = {"dir": stat.S_IFDIR, "file": stat.S_IFREG, "socket": stat.S_IFSOCK}
    return SimpleNamespace(st_mode=kinds[kind] | mode, st_uid=uid, st_size=size)


problem = main.path_problem
assert problem(info("dir"), UID, "dir") is None
assert problem(info("file", mode=0o600), UID, "file") is None
assert problem(info("socket", mode=0o600), UID, "socket") is None
assert problem(info("file", uid=0, mode=0o600), UID, "file") == "owned by another user"
assert problem(info("file", mode=0o644), UID, "file") == "open to other users"
assert problem(info("dir", mode=0o750), UID, "dir") == "open to other users"
assert problem(info("socket", mode=0o666), UID, "socket") == "open to other users"
assert problem(info("file", mode=0o600, size=5000), UID, "file") == "too large"
assert problem(info("file", mode=0o600), UID, "dir") == "not a dir"
assert problem(info("dir"), UID, "socket") == "not a socket"

# XDG_RUNTIME_DIR first, then the systemd one, without duplicates.
dirs = main.runtime_dirs(UID, {"XDG_RUNTIME_DIR": "/run/user/1000"})
assert dirs == [Path("/run/user/1000")], dirs

with tempfile.TemporaryDirectory() as empty:
    reply = asyncio.run(main.call("snapshot", {}, 2_000_000_000, {"XDG_RUNTIME_DIR": str(Path(empty) / "missing")}))
    assert reply == {"ok": False, "error": main.DISCONNECTED}, reply

try:
    asyncio.run(main.call("shutdown", {}, UID, {}))
    raise AssertionError("an unknown command must be refused")
except ValueError:
    pass

print("backend checks passed")
