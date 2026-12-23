"""Stands in for a coding agent in the demo: draws its screen, reports its status to Herdr, and does nothing else.

`python agent.py <spec.json>`. The spec is read again whenever it changes, so a scene can move an agent on.
"""

import json
import os
import shutil
import sys
import time
from pathlib import Path
from typing import NotRequired, TypedDict, cast


class Spec(TypedDict):
    app: str
    banner: str
    subtitle: str
    screen: list[str]
    status: str
    title: str
    folder: str
    doing: NotRequired[str]
    record: NotRequired[str]
    record_fields: NotRequired[dict[str, object]]


ACCENT = {"claude-code": "38;5;173", "codex": "38;5;252", "copilot": "38;5;141", "antigravity": "38;5;111"}
STYLES = {
    ">": ("48;5;236;38;5;254", "> "),  # what the person typed
    "*": ("39", "● "),  # what the agent says
    "$": ("38;5;114", "● "),  # a call that is done
    "~": ("38;5;245", "  ⎿  "),  # its output
    "+": ("38;5;114", "     + "),
    "-": ("38;5;174", "     - "),
    "?": ("1;38;5;222", "  "),
    ".": ("38;5;245", "  "),
}


def wrap(text: str, width: int) -> list[str]:
    lines: list[str] = []
    line = ""
    for word in text.split(" "):
        if line and len(line) + 1 + len(word) > width:
            lines.append(line)
            line = word
        else:
            line = f"{line} {word}" if line else word
    return [*lines, line]


def screen(spec: Spec, spin: str) -> str:
    width, height = shutil.get_terminal_size((100, 30))
    accent = ACCENT[spec["app"]]
    rows = [f"\x1b[1;{accent}m{spec['banner']}\x1b[0m", f"\x1b[38;5;245m{spec['subtitle']}\x1b[0m", ""]
    for line in spec["screen"]:
        if not line:
            rows.append("")
            continue
        style, lead = STYLES[line[0]]
        for i, part in enumerate(wrap(line[2:], max(20, width - len(lead) - 4))):
            text = (lead if i == 0 else " " * len(lead)) + part
            if line[0] == ">":
                text = text.ljust(width - 2)
            rows.append(f"\x1b[{style}m{text}\x1b[0m")
    if spec["status"] == "working":
        rows += ["", f"\x1b[{accent}m{spin} {spec.get('doing', 'Working')}…\x1b[0m"]
    rule = "\x1b[38;5;240m" + "─" * (width - 2) + "\x1b[0m"
    foot = [rule, "\x1b[39m> \x1b[7m \x1b[0m", rule]
    room = height - len(foot) - 1
    rows = rows[-room:]
    rows += [""] * (room - len(rows))
    return "\x1b[?25l\x1b[H" + "\r\n".join(f"{row}\x1b[K" for row in [*rows, *foot]) + "\x1b[J"


def main() -> None:
    path = Path(sys.argv[1])
    out = sys.stdout.buffer
    record = None
    shown: Spec | None = None
    spun = 0
    while True:
        try:
            spec = cast(Spec, json.loads(path.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            time.sleep(0.2)
            continue
        if record is None and (named := spec.get("record")):
            record = Path(named.replace("{pid}", str(os.getpid())))
            record.parent.mkdir(parents=True, exist_ok=True)
            now = int(time.time() * 1000)
            fields = spec.get("record_fields", {}) | {"pid": os.getpid(), "updatedAt": now}
            _ = record.write_text(json.dumps(fields) if record.suffix == ".json" else "", encoding="utf-8")
        if spec != shown:
            os.chdir(spec["folder"])
            kind = ":kind=question" if spec["status"] == "blocked" else ""
            where = spec["folder"].replace("\\", "/")
            state = f"state={spec['status']}:app={spec['app']}{kind}"
            _ = out.write(f"\x1b]7;file:///{where}\x1b\\\x1b]0;{spec['title']}\x07\x1b]7501;{state}\x1b\\".encode())
        _ = out.write(screen(spec, "✶✸✹✺✹✸"[spun % 6]).encode())
        out.flush()
        shown, spun = spec, spun + 1
        time.sleep(0.4)


if __name__ == "__main__":
    main()
