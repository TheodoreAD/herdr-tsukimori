"""The hook that tells Herdr what Cursor does: `config/hooks/cursor_status.py`."""

import json
import os
import subprocess
import sys
from pathlib import Path
from typing import cast, final

import pytest

from config.hooks import cursor_status as hook

HOOK = Path(hook.__file__)
CHAT = "11111111-2222-3333-4444-555555555555"
INSIDE = {"HC_TERMINAL_ID": "t1"}


@pytest.mark.parametrize(
    ("event", "state"),
    [
        ({"hook_event_name": "sessionStart"}, "idle"),
        ({"hook_event_name": "beforeSubmitPrompt"}, "working"),
        ({"hook_event_name": "stop", "status": "completed"}, "done"),
        ({"hook_event_name": "stop", "status": "error"}, "error"),
        ({"hook_event_name": "stop", "status": "aborted"}, "idle"),
        ({"hook_event_name": "sessionEnd"}, "idle"),
        ({"hook_event_name": "somethingNew"}, None),
    ],
)
def test_state_of(event: dict[str, object], state: str | None) -> None:
    assert hook.state_of(event) == state


@pytest.mark.parametrize(
    "between",
    [
        ["uv.exe", "uv.exe", "pwsh.exe", "pwsh.exe"],
        ["/usr/bin/python3.12", "/opt/homebrew/bin/uv", "-zsh"],
        [],
    ],
)
def test_cursor_is_the_first_above_that_starts_no_hooks(between: list[str]) -> None:
    names = ["python", *between, "/home/me/.local/share/cursor-agent/node", "zsh", "herdr-core"]
    table = {10 + i: hook.Process(11 + i, name) for i, name in enumerate(names)}
    assert hook.cursor_above(10, table) == 11 + len(between)


def test_no_cursor_above() -> None:
    assert hook.cursor_above(1, {1: hook.Process(2, "python"), 2: hook.Process(0, "bash")}) is None
    assert hook.cursor_above(1, {}) is None


def test_ps_rows() -> None:
    text = "    1     0 ??       /sbin/launchd\n  312     1 ttys003  /Applications/My App/node\nPID x\n"
    assert hook.parse_ps(text) == {
        1: hook.Process(0, "/sbin/launchd", "??"),
        312: hook.Process(1, "/Applications/My App/node", "ttys003"),
    }


@final
class Machine:
    """A home folder, and a Cursor with process id 50 above the hook."""

    def __init__(self, home: Path, *, terminal: bool = True) -> None:
        self.home = home
        self.terminal = terminal
        self.said: list[str] = []

    def report(self, name: str, environment: dict[str, str] = INSIDE, **more: object) -> None:
        event = {"hook_event_name": name, "conversation_id": CHAT, "workspace_roots": ["/work"], **more}
        table = {os.getpid(): hook.Process(50, "python"), 50: hook.Process(1, "node")}

        def tell(text: str, _cursor: int, _table: object) -> bool:
            self.said.append(text)
            return self.terminal

        hook.report(event, environment, self.home, lambda: table, tell)

    def note(self, name: str) -> dict[str, object] | None:
        path = self.home / hook.STATE / name
        return cast(dict[str, object], json.loads(path.read_text(encoding="utf-8"))) if path.is_file() else None


def test_a_turn_is_told_and_the_chat_is_noted(tmp_path: Path) -> None:
    machine = Machine(tmp_path)
    machine.report("beforeSubmitPrompt")
    assert machine.note(f"chats/{CHAT}.json") == {"chat": CHAT, "folder": "/work", "transcript": None}

    transcript = tmp_path / f".cursor/projects/work/agent-transcripts/{CHAT}/{CHAT}.jsonl"
    transcript.parent.mkdir(parents=True)
    transcript.touch()
    machine.report("stop", status="completed")

    assert machine.said == ["\x1b]7501;state=working:app=cursor\x1b\\", "\x1b]7501;state=done:app=cursor\x1b\\"]
    assert (machine.note(f"chats/{CHAT}.json") or {})["transcript"] == transcript.as_posix()
    assert (machine.note("running/50.json") or {})["chat"] == CHAT

    machine.report("sessionEnd")
    assert machine.said[2:] == ["\x1b]7501;state=idle:app=cursor\x1b\\"]
    assert machine.note("running/50.json") is None
    assert machine.note(f"chats/{CHAT}.json") is not None


def test_cursors_own_folder_for_its_data(tmp_path: Path) -> None:
    transcript = tmp_path / f"data/projects/work/agent-transcripts/{CHAT}/{CHAT}.jsonl"
    transcript.parent.mkdir(parents=True)
    transcript.touch()
    machine = Machine(tmp_path)
    machine.report("stop", INSIDE | {"CURSOR_DATA_DIR": str(tmp_path / "data")}, status="completed")
    assert (machine.note(f"chats/{CHAT}.json") or {})["transcript"] == transcript.as_posix()


def test_nothing_happens_outside_herdr_or_without_a_terminal(tmp_path: Path) -> None:
    outside = Machine(tmp_path)
    outside.report("stop", {}, status="completed")
    assert outside.said == []
    editor = Machine(tmp_path, terminal=False)
    editor.report("stop", status="completed")
    assert list(tmp_path.iterdir()) == []


@pytest.mark.parametrize("given", [b"", b"not JSON", b"[]", b"\xef\xbb\xbf{}"])
def test_it_never_stands_in_cursors_way(given: bytes, tmp_path: Path) -> None:
    environment = {k: v for k, v in os.environ.items() if k != "HC_TERMINAL_ID"}
    environment |= {"HOME": str(tmp_path), "USERPROFILE": str(tmp_path)}
    done = subprocess.run([sys.executable, str(HOOK)], input=given, env=environment, capture_output=True, check=False)
    assert (done.returncode, done.stdout.strip()) == (0, b"{}")
