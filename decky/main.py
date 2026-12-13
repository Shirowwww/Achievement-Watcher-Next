"""Decky backend for Achievement Watcher Next: a client of the app's local bridge, nothing more.

The app writes bridge.json in a private folder of the user's runtime directory. Every path is
checked before the token is read: owned by the Deck's user and closed to everyone else.
"""
import asyncio
import json
import os
import re
import stat
from pathlib import Path

try:
    import decky
except ImportError:  # the repository's tests load this file without Decky
    decky = None

PROTOCOL = 1
FOLDER = "aw-next-decky"
METHODS = {
    "snapshot", "games", "pin", "open-app", "open-overlay",
    "notifications:ready", "notifications:poll", "notifications:ack",
}
MAX_REQUEST = 32 * 1024
MAX_RESPONSE = 2 * 1024 * 1024 + 1
MAX_DESCRIPTOR = 4096
POLL_SECONDS = 0.25
LEASE_SECONDS = 7
TOKEN = re.compile(r"^[0-9a-f]{64}$")
DISCONNECTED = "Achievement Watcher is not reachable. Start it, then retry."


class BridgeError(Exception):
    pass


def path_problem(info, uid, kind):
    """Why a bridge path cannot be trusted, or None."""
    checks = {"dir": stat.S_ISDIR, "file": stat.S_ISREG, "socket": stat.S_ISSOCK}
    if not checks[kind](info.st_mode):
        return "not a " + kind
    if info.st_uid != uid:
        return "owned by another user"
    if info.st_mode & 0o077:
        return "open to other users"
    if kind == "file" and info.st_size > MAX_DESCRIPTOR:
        return "too large"
    return None


def runtime_dirs(uid, env):
    found = []
    for value in (env.get("XDG_RUNTIME_DIR", ""), "/run/user/%d" % uid):
        if value and Path(value) not in found:
            found.append(Path(value))
    return found


def read_connection(uid, env):
    """The socket and token the app published, or None when it is not running."""
    for runtime in runtime_dirs(uid, env):
        try:
            if path_problem(runtime.lstat(), uid, "dir"):
                continue  # root's runtime directory when the loader runs as root
            folder = runtime / FOLDER
            problem = path_problem(folder.lstat(), uid, "dir")
            if problem:
                raise BridgeError("bridge folder " + problem)
            descriptor = folder / "bridge.json"
            problem = path_problem(descriptor.lstat(), uid, "file")
            if problem:
                raise BridgeError("bridge.json " + problem)
            connection = json.loads(descriptor.read_text(encoding="utf-8"))
        except FileNotFoundError:
            continue
        if not isinstance(connection, dict):
            raise BridgeError("bridge.json is unreadable")
        if connection.get("protocol") != PROTOCOL:
            raise BridgeError("The plugin and Achievement Watcher do not speak the same protocol. Update both.")
        socket_path = folder / "bridge.sock"
        if connection.get("socket") != str(socket_path) or not TOKEN.match(str(connection.get("token", ""))):
            raise BridgeError("bridge.json does not describe this folder")
        problem = path_problem(socket_path.lstat(), uid, "socket")
        if problem:
            raise BridgeError("bridge socket " + problem)
        return socket_path, connection["token"]
    return None


def user_uid():
    home = getattr(decky, "DECKY_USER_HOME", "") if decky else ""
    return Path(home).stat().st_uid if home else os.getuid()


async def call(method, params, uid, env):
    if method not in METHODS or (params is not None and not isinstance(params, dict)):
        raise ValueError("unsupported command")
    try:
        connection = read_connection(uid, env)
    except BridgeError as error:
        return {"ok": False, "error": str(error)}
    if not connection:
        return {"ok": False, "error": DISCONNECTED}
    socket_path, token = connection
    payload = json.dumps({"protocol": PROTOCOL, "token": token, "method": method, "params": params or {}}, ensure_ascii=False).encode() + b"\n"
    if len(payload) > MAX_REQUEST:
        raise ValueError("request too large")
    writer = None
    try:
        reader, writer = await asyncio.wait_for(asyncio.open_unix_connection(str(socket_path), limit=MAX_RESPONSE), 2)
        writer.write(payload)
        await writer.drain()
        data = json.loads(await asyncio.wait_for(reader.readline(), 10))
        if not isinstance(data, dict) or data.get("protocol") != PROTOCOL:
            return {"ok": False, "error": "The plugin and Achievement Watcher do not speak the same protocol. Update both."}
        return data
    except (ConnectionError, OSError, asyncio.TimeoutError, ValueError):
        return {"ok": False, "error": DISCONNECTED}
    finally:
        if writer:
            writer.close()
            try:
                await writer.wait_closed()
            except OSError:
                pass


class Plugin:
    async def request(self, method: str, params: dict = None):
        return await call(method, params, user_uid(), os.environ)

    async def frontend(self, session: str, active: bool = True):
        response = await self.request("notifications:ready", {"session": session, "active": active})
        if response.get("ok") and active:
            self.frontend_session = session
            self.frontend_until = asyncio.get_running_loop().time() + LEASE_SECONDS
        elif not active:
            self.frontend_until = 0
        return response

    async def acknowledgement(self, session: str, event_id: str, stage: str):
        return await self.request("notifications:ack", {"session": session, "id": event_id, "stage": stage})

    async def _notifications(self):
        while True:
            try:
                if asyncio.get_running_loop().time() < self.frontend_until:
                    response = await self.request("notifications:poll", {"session": self.frontend_session})
                    if response.get("ok"):
                        for event in response.get("result") or []:
                            await decky.emit("aw_notification", event)
            except asyncio.CancelledError:
                raise
            except Exception as error:  # keep polling: the app may restart
                decky.logger.warning("Achievement Watcher bridge: %s", type(error).__name__)
            await asyncio.sleep(POLL_SECONDS)

    async def _main(self):
        self.frontend_session = ""
        self.frontend_until = 0
        self.notification_task = asyncio.create_task(self._notifications())

    async def _unload(self):
        task = getattr(self, "notification_task", None)
        if task:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
