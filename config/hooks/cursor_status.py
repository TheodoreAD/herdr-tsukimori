# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""Tells Herdr what Cursor's command line program is doing, which Cursor itself does not.

Cursor runs this as a hook (`hooks.json`) with what happened as JSON on stdin. Two things come of it:

- the status, as the sequence every other agent program sends to its own terminal (OSC 7501). From it Herdr knows that
  Cursor runs there, and whether it works, is done or failed;
- which chat runs in which process, in `~/.local/state/herdr-tsukimori/cursor/`, for the mods that bring a chat back
  after a reboot and show its timeline. A mod cannot read `$XDG_STATE_HOME`, so the folder is always that one.

It sends nothing anywhere, prints `{}`, which lets Cursor go on, and never fails: a hook that does would be in the way
of somebody's work. Outside a terminal of Herdr's it does nothing at all.
"""

import ctypes
import json
import os
import re
import subprocess
import sys
import time
from collections.abc import Callable, Mapping
from pathlib import Path
from typing import ClassVar, NamedTuple, cast, final

STATE = Path(".local") / "state" / "herdr-tsukimori" / "cursor"
CHAT = re.compile(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")
# What may stand between Cursor and this script: whatever starts a hook, and what starts Python.
LAUNCHER = re.compile(r"(?:uvx?|python[\d.]*w?|sh|bash|zsh|dash|fish|cmd|powershell|pwsh)(?:\.exe)?", re.IGNORECASE)
NO_TERMINAL = {"", "?", "??", "-"}
WAYS_UP = 20


class Process(NamedTuple):
    """One row of the process table."""

    parent: int
    name: str
    terminal: str = ""


def state_of(event: Mapping[str, object]) -> str | None:
    """The word for Herdr, or None for an event that changes nothing."""
    name = event.get("hook_event_name")
    # Nothing takes a status back while the shell around Cursor goes on, so an ended session is one at rest.
    if name in {"sessionStart", "sessionEnd"}:
        return "idle"
    if name == "beforeSubmitPrompt":
        return "working"
    if name == "stop":
        return {"completed": "done", "error": "error"}.get(str(event.get("status")), "idle")
    return None


def cursor_above(pid: int, table: Mapping[int, Process]) -> int | None:
    """The process of Cursor that a hook with this id was started by."""
    for _ in range(WAYS_UP):
        row = table.get(pid)
        above = table.get(row.parent) if row else None
        if row is None or above is None:
            return None
        pid = row.parent
        if not LAUNCHER.fullmatch(above.name.replace("\\", "/").rsplit("/", 1)[-1].lstrip("-")):
            return pid
    return None


def parse_ps(text: str) -> dict[int, Process]:
    """The rows of `ps -A -o pid=,ppid=,tty=,comm=`; a name may hold spaces."""
    rows = (line.split(None, 3) for line in text.splitlines())
    return {
        int(row[0]): Process(int(row[1]), row[3].strip(), row[2])
        for row in rows
        if len(row) == 4 and row[0].isdigit() and row[1].isdigit()
    }


def note(home: Path, event: Mapping[str, object], cursor: int, data: Path) -> None:
    """Write down which chat this process has, and where the chat's transcript is once there is one."""
    chat = str(event.get("conversation_id") or event.get("session_id") or "")
    running = home / STATE / "running" / f"{cursor}.json"
    if event.get("hook_event_name") == "sessionEnd":
        running.unlink(missing_ok=True)
        return
    if not CHAT.fullmatch(chat):
        return
    roots = event.get("workspace_roots")
    folder = str(cast(list[object], roots)[0]) if isinstance(roots, list) and roots else None
    # Cursor names the folder after the project in a way of its own, so it is looked for and not worked out.
    found = next(data.glob(f"projects/*/agent-transcripts/{chat}/{chat}.jsonl"), None)
    known = {"chat": chat, "folder": folder, "transcript": found.as_posix() if found else None}
    write(home / STATE / "chats" / f"{chat}.json", known)
    write(running, {"chat": chat, "at": int(time.time() * 1000)})


def write(path: Path, value: object) -> None:
    """Whole or not at all: a mod may be reading it."""
    path.parent.mkdir(parents=True, exist_ok=True)
    half = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    _ = half.write_text(json.dumps(value), encoding="utf-8")
    _ = half.replace(path)


def _windows_processes() -> dict[int, Process]:
    # `windll` and the structure exist on Windows only, and so does what they are asked for.
    kernel = _kernel()

    @final
    class Entry(ctypes.Structure):
        _fields_: ClassVar = [
            ("size", ctypes.c_uint32),
            ("usage", ctypes.c_uint32),
            ("pid", ctypes.c_uint32),
            ("heap", ctypes.c_size_t),
            ("module", ctypes.c_uint32),
            ("threads", ctypes.c_uint32),
            ("parent", ctypes.c_uint32),
            ("priority", ctypes.c_int32),
            ("flags", ctypes.c_uint32),
            ("name", ctypes.c_wchar * 260),
        ]

    kernel.CreateToolhelp32Snapshot.restype = ctypes.c_void_p
    every = ctypes.c_void_p(cast(int, kernel.CreateToolhelp32Snapshot(2, 0)))
    entry = Entry(size=ctypes.sizeof(Entry))
    table: dict[int, Process] = {}
    more = cast(int, kernel.Process32FirstW(every, ctypes.byref(entry)))
    while more:
        row = [cast(int | str, getattr(entry, name)) for name in ("pid", "parent", "name")]
        table[int(row[0])] = Process(int(row[1]), str(row[2]))
        more = cast(int, kernel.Process32NextW(every, ctypes.byref(entry)))
    kernel.CloseHandle(every)
    return table


def _kernel() -> ctypes.CDLL:
    return cast(ctypes.CDLL, getattr(ctypes, "WinDLL")("kernel32"))  # noqa: B009 (not there on other systems)


def _windows_say(text: str, cursor: int, _table: Mapping[int, Process]) -> bool:
    """Cursor gives a hook a hidden console of its own, so this leaves that one for Cursor's."""
    kernel = _kernel()
    kernel.FreeConsole()
    if not kernel.AttachConsole(cursor):
        return False
    _ = Path("CONOUT$").write_text(text, encoding="utf-8")
    return True


def _unix_processes() -> dict[int, Process]:
    asked = ["ps", "-A", "-o", "pid=,ppid=,tty=,comm="]
    return parse_ps(subprocess.run(asked, capture_output=True, text=True, timeout=5, check=False).stdout)


def _unix_say(text: str, cursor: int, table: Mapping[int, Process]) -> bool:
    """A hook may have no terminal of its own, so this writes to the one Cursor is in."""
    terminal = table[cursor].terminal
    if terminal in NO_TERMINAL:
        return False
    _ = Path("/dev", terminal).write_text(text, encoding="utf-8")
    return True


WINDOWS = sys.platform == "win32"
processes = _windows_processes if WINDOWS else _unix_processes
say = _windows_say if WINDOWS else _unix_say


def report(
    event: Mapping[str, object],
    environment: Mapping[str, str],
    home: Path,
    table: Callable[[], Mapping[int, Process]] = processes,
    tell: Callable[[str, int, Mapping[int, Process]], bool] = say,
) -> None:
    """Do both things this script is for."""
    if "HC_TERMINAL_ID" not in environment:
        return
    rows = table()
    cursor = cursor_above(os.getpid(), rows)
    if cursor is None:
        return
    state = state_of(event)
    # Cursor's editor runs the same hooks. It is in no terminal, and its chats are not Herdr's to know.
    if state is not None and not tell(f"\x1b]7501;state={state}:app=cursor\x1b\\", cursor, rows):
        return
    note(home, event, cursor, Path(environment.get("CURSOR_DATA_DIR") or home / ".cursor"))


def main() -> None:
    try:
        event = cast(object, json.loads(sys.stdin.buffer.read().decode("utf-8-sig") or "{}"))
        if isinstance(event, dict):
            report(cast(dict[str, object], event), os.environ, Path.home())
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        print(f"cursor-status: {error}", file=sys.stderr)
    print("{}")


if __name__ == "__main__":
    main()
