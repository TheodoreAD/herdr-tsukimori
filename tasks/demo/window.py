"""The demo's own Herdr: a second window with a home folder and a herdr-core of its own.

It sees nothing of the person's terminals, sessions or settings, and nothing of it reaches theirs. Clicks are messages
posted to the demo's window, at the pixels of its pictures, so the person's pointer never moves. Windows only.
"""

import ctypes
import json
import os
import shutil
import subprocess
import time
from collections.abc import Callable, Mapping
from contextlib import suppress
from pathlib import Path
from typing import cast

ROOT = Path.home() / ".cache" / "herdr-tsukimori-demo"
HOME = ROOT / "home"
APP = HOME / ".config" / "herdr-app"
SPECS = HOME / ".demo"
_PID = ROOT / "app.pid"
_SESSION = "tsukimori-demo"
# What would lead a program in the demo to the person's own accounts, sessions or terminals.
_PRIVATE = ("HC_", "HERDR_", "CLAUDE", "ANTHROPIC", "OPENAI", "CODEX", "COPILOT", "GEMINI", "GH_", "GITHUB_", "XDG_")

_MOVE, _DOWN, _UP, _KEY_DOWN, _KEY_UP = 0x200, 0x201, 0x202, 0x100, 0x101
_ESCAPE = 0x1B
_SYNCHRONIZE = 0x00100000  # the right to wait for a process
_DYING = 90  # seconds: a Herdr that was ended has taken a minute to go


def environment() -> dict[str, str]:
    env = {name: value for name, value in os.environ.items() if not name.upper().startswith(_PRIVATE)}
    return env | {
        "USERPROFILE": str(HOME),
        "HOME": str(HOME),
        "LOCALAPPDATA": str(HOME / "AppData" / "Local"),
        "APPDATA": str(HOME / "AppData" / "Roaming"),
        "HERDR_APP_HOME": str(APP),
        "HC_SESSION": _SESSION,
        "HERDR_TELEMETRY": "0",
        "DO_NOT_TRACK": "1",
        "HERDR_APP_NO_UPDATE": "1",
        "HERDR_APP_NO_SOUND": "1",
        "GH_CONFIG_DIR": str(HOME / ".config" / "gh"),
        "GIT_CONFIG_GLOBAL": str(HOME / ".gitconfig"),
        "GIT_CONFIG_NOSYSTEM": "1",
    }


def _program(name: str) -> str:
    found = shutil.which(name)
    if found is None:
        raise FileNotFoundError(f"{name} is not on the PATH: the demo needs Herdr desktop")
    return found


def app(*args: str, seconds: float = 30) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [_program("herdr-app"), *args],
        env=environment(),
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=seconds,
        check=False,
    )


def do(command: str, args: Mapping[str, object] | None = None) -> None:
    """Run one of Herdr's commands, or a mod's, in the demo's window."""
    done = app("do", command, json.dumps(args or {}))
    if done.returncode != 0:
        raise RuntimeError(f"{command}: {(done.stdout + done.stderr).strip()[:300]}")


def shot(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    _ = app("shot", str(path))


def record(folder: Path, seconds: float) -> list[tuple[str, float]]:
    """Pictures one after the other for so long, each with the time it was taken at."""
    began = time.monotonic()
    taken: list[tuple[str, float]] = []
    while (now := time.monotonic() - began) < seconds:
        path = folder / f"{len(taken):03}.png"
        shot(path)
        taken.append((str(path), now))
    return taken


def errors() -> list[str]:
    return cast(dict[str, list[str]], json.loads(app("status").stdout))["errors"]


def _wait_until_gone(pid: int) -> None:
    kernel32 = _library("kernel32")
    kernel32.OpenProcess.restype = ctypes.c_void_p
    handle = cast(int | None, kernel32.OpenProcess(_SYNCHRONIZE, False, pid))
    if not handle:
        return  # gone already
    left = cast(int, kernel32.WaitForSingleObject(ctypes.c_void_p(handle), int(_DYING * 1000)))
    kernel32.CloseHandle(ctypes.c_void_p(handle))
    if left != 0:
        raise TimeoutError(f"the demo's window, process {pid}, was ended and is still there after {_DYING} s")


def _close() -> None:
    """End the window this module started, and no other. It is gone when this returns, because a second one opened
    a second after the first was ended often did not answer."""
    if _PID.is_file():
        pid = _PID.read_text()
        _ = subprocess.run(["taskkill", "/PID", pid, "/F"], capture_output=True, check=False)
        _wait_until_gone(int(pid))
        _PID.unlink()


def _open() -> None:
    env = environment()
    for name in ("LOCALAPPDATA", "APPDATA"):
        Path(env[name]).mkdir(parents=True, exist_ok=True)
    with (ROOT / "app.log").open("wb") as log:
        window = subprocess.Popen(
            [_program("herdr-app")], env=env, cwd=HOME, stdin=subprocess.DEVNULL, stdout=log, stderr=log
        )
    _ = _PID.write_text(str(window.pid))
    end = time.monotonic() + 20
    while time.monotonic() < end:
        with suppress(ValueError, subprocess.TimeoutExpired):
            if "layout" in json.loads(app("status", seconds=5).stdout):
                return
        time.sleep(0.4)
    raise TimeoutError(f"the demo's window did not answer; see {ROOT / 'app.log'}")


def stop() -> None:
    _close()
    _ = subprocess.run([_program("hc"), "server", "stop"], env=environment(), capture_output=True, check=False)
    time.sleep(1)


def fresh() -> None:
    """An empty home that Herdr has started in once, so that its own files are there, and closed again."""

    def force(function: object, name: str, _error: object) -> None:
        Path(name).chmod(0o700)  # git writes its objects read-only
        if callable(function):
            _ = function(name)

    stop()
    if HOME.exists():
        shutil.rmtree(HOME, onexc=force)
    HOME.mkdir(parents=True)
    _open()
    _close()
    time.sleep(1)


def reopen() -> None:
    _open()
    time.sleep(1)


def _library(name: str) -> ctypes.CDLL:
    """One of Windows' own. Looked up by its name, because this module is also read where `ctypes` has no `WinDLL`."""
    return cast(Callable[[str], ctypes.CDLL], vars(ctypes)["WinDLL"])(name)


def _handle() -> int:
    user32 = _library("user32")
    # Without it Windows scales what this process posts, and on a display of 125% every click lands beside its place.
    user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
    wanted = int(_PID.read_text())
    found: list[tuple[int, int]] = []

    def look(handle: int, _: int) -> bool:
        owner = ctypes.c_ulong()
        user32.GetWindowThreadProcessId(ctypes.c_void_p(handle), ctypes.byref(owner))
        if owner.value == wanted and user32.IsWindowVisible(ctypes.c_void_p(handle)):
            corners = (ctypes.c_long * 4)()
            user32.GetClientRect(ctypes.c_void_p(handle), corners)
            found.append((corners[2] * corners[3], handle))
        return True

    callback = ctypes.CFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)(look)
    user32.EnumWindows(callback, None)
    if not found:
        raise RuntimeError("the demo's window is not open: run `inv showcase.start`")
    return max(found)[1]


def _post(message: int, key: int, where: int = 0) -> None:
    _library("user32").PostMessageW(
        ctypes.c_void_p(_handle()), ctypes.c_uint(message), ctypes.c_size_t(key), ctypes.c_ssize_t(where)
    )


def click(x: int, y: int) -> None:
    where = (y << 16) | x
    _post(_MOVE, 0, where)
    time.sleep(0.15)
    _post(_DOWN, 1, where)
    time.sleep(0.05)
    _post(_UP, 0, where)
    time.sleep(0.3)


def rest_pointer() -> None:
    """Put the demo's idea of the pointer where nothing answers to it, so that no picture shows a row under it."""
    _post(_MOVE, 0, (1100 << 16) | 900)
    time.sleep(0.2)


def escape() -> None:
    _post(_KEY_DOWN, _ESCAPE)
    _post(_KEY_UP, _ESCAPE)
    time.sleep(0.3)


def since_boot() -> float:
    """Seconds since this computer started."""
    ticks = _library("kernel32").GetTickCount64
    ticks.restype = ctypes.c_ulonglong
    return cast(int, ticks()) / 1000
