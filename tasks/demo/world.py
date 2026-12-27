"""A made-up computer for the demo: three projects, six agents, and the files each program would have written.

Every name, number and word is invented. The records have the form the programs write today, as the mods' tests have it, so
what shows is what the mods make of real ones.
"""

# ruff: noqa: E501, RUF001
# The agents' screens and records read best as one line each.

import json
import shutil
import subprocess
import sys
import time
import uuid
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Self, cast, final

from .window import APP, HOME, SPECS, do, environment, since_boot

_SOURCE = Path(__file__).parent.parent.parent / "config" / "herdr-app"
_REAL_MODS = Path.home() / ".config" / "herdr-app" / "mods"
_AGENT = Path(__file__).with_name("agent.py")
# Other authors' mods, which the Estro layout names. They come from the person's own Herdr, where they are installed.
_OTHERS = ("better-files", "better-changes", "better-icons", "branch-pr", "issues")
PROJECTS = HOME / "projects"
NOW = time.time()
OPUS, SONNET, HAIKU = "claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5"
_NAMES = {OPUS: "Opus 5.6", SONNET: "Sonnet 5.6", HAIKU: "Haiku 5.5"}

# A record of a program, as it goes into its file.
Json = dict[str, object]


def _line(record: Json) -> str:
    return json.dumps(record, separators=(",", ":")) + "\n"  # Claude Code's own form, which the mods look for


def iso(minutes_ago: float) -> str:
    return datetime.fromtimestamp(NOW - minutes_ago * 60, UTC).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def put(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    _ = path.write_text(text, encoding="utf-8", newline="\n")


def sid(name: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"tsukimori-demo/{name}"))


@final
class Claude:
    """A Claude Code transcript, turn by turn; time runs from `start` minutes ago in the given steps."""

    def __init__(self, name: str, folder: Path, model: str, start: float) -> None:
        self.id, self.folder, self.model, self.at = sid(name), folder, model, start
        self.rows: list[Json] = []
        self.n = 0
        self.last = ""
        self.cached = 30_000
        slug = "".join(c if c.isalnum() else "-" for c in str(folder))
        self.path = HOME / ".claude" / "projects" / slug / f"{self.id}.jsonl"

    def _row(self, kind: str, message: Json, wait: float) -> None:
        self.at -= wait
        self.n += 1
        self.rows.append(
            {
                "type": kind,
                "uuid": f"{self.id[:8]}-{self.n}",
                "timestamp": iso(max(self.at, 0.02)),
                "cwd": str(self.folder),
                "sessionId": self.id,
                "gitBranch": "main",
                "message": message,
            }
        )

    def _usage(self, out: int) -> Json:
        self.cached += 2_400
        return {
            "input_tokens": 12,
            "cache_creation_input_tokens": 2_400,
            "cache_read_input_tokens": self.cached,
            "output_tokens": out,
        }

    def ask(self, text: str, wait: float = 1.0) -> Self:
        self._row("user", {"role": "user", "content": text}, wait)
        return self

    def _assistant(self, block: Json, out: int, wait: float) -> None:
        self._row(
            "assistant",
            {
                "id": f"msg_{self.id[:6]}_{self.n}",
                "role": "assistant",
                "model": self.model,
                "content": [block],
                "usage": self._usage(out),
                "stop_reason": "end_turn" if block["type"] == "text" else "tool_use",
            },
            wait,
        )

    def call(
        self, tool: str, result: str | None = "ok", wait: float = 0.3, *, error: bool = False, **args: object
    ) -> Self:
        return self._call(tool, result, wait, args, error=error)

    def _call(self, tool: str, result: str | None, wait: float, args: Json, *, error: bool = False) -> Self:
        call = f"toolu_{self.id[:6]}{self.n:03d}"
        self._assistant({"type": "tool_use", "id": call, "name": tool, "input": args}, 420, wait)
        if result is not None:
            self._row(
                "user",
                {
                    "role": "user",
                    "content": [{"type": "tool_result", "tool_use_id": call, "content": result, "is_error": error}],
                },
                wait / 2,
            )
        self.last = call
        return self

    def say(self, text: str, wait: float = 0.3) -> Self:
        self._assistant({"type": "text", "text": text}, 900, wait)
        return self

    def save(self) -> None:
        put(self.path, "".join(_line(r) for r in self.rows))

    def subagent(
        self,
        name: str,
        about: str,
        model: str,
        minutes_ago: float,
        prompt: str,
        steps: list[tuple[str, Json, str]],
        report: str | None,
    ) -> None:
        inner = Claude(f"{self.id}/{name}", self.folder, model, minutes_ago)
        inner.id = self.id
        _ = inner.ask(prompt, 0)
        for tool, args, result in steps:
            _ = inner._call(tool, result, 0.2, args)
        if report:
            _ = inner.say(report)
        for row in inner.rows:
            row["isSidechain"], row["agentId"] = True, name
        folder = self.path.with_suffix("") / "subagents"
        put(folder / f"agent-{name}.jsonl", "".join(_line(r) for r in inner.rows))
        meta = {
            "agentType": "general-purpose",
            "description": about,
            "toolUseId": self.last,
            "model": model,
            "requestShape": "background",
            "spawnDepth": 1,
        }
        put(folder / f"agent-{name}.meta.json", json.dumps(meta | ({"finished": True} if report else {})))


def saved_status(one: Claude, effort: str, usd: float, used: int, five: int, week: int) -> None:
    put(
        HOME / ".cache" / "claude-status" / f"{one.id}.json",
        json.dumps(
            {
                "session_id": one.id,
                "cwd": str(one.folder),
                "effort": {"level": effort},
                "model": {"id": one.model, "display_name": _NAMES[one.model]},
                "workspace": {"current_dir": str(one.folder)},
                "cost": {
                    "total_cost_usd": usd,
                    "total_duration_ms": 5_400_000,
                    "total_api_duration_ms": 2_100_000,
                    "total_lines_added": 214,
                    "total_lines_removed": 61,
                },
                "context_window": {
                    "context_window_size": 200_000,
                    "used_percentage": used,
                    "remaining_percentage": 100 - used,
                    "total_input_tokens": used * 2000,
                    "total_output_tokens": 18_000,
                },
                "prompt_cache": {
                    "warm": True,
                    "ttl": "1h",
                    "expires_at": int(NOW + 3100),
                    "requests": 60,
                    "misses": 1,
                    "hit_ratio": 0.97,
                },
                "rate_limits": {
                    "five_hour": {"used_percentage": five, "resets_at": int(NOW + 2.3 * 3600)},
                    "seven_day": {"used_percentage": week, "resets_at": int(NOW + 3.4 * 86400)},
                },
            }
        ),
    )


def git(folder: Path, *args: str) -> None:
    _ = subprocess.run(["git", "-C", str(folder), *args], env=environment(), check=True, capture_output=True)


def project(name: str, files: dict[str, str], commits: list[str], branch: str | None, later: dict[str, str]) -> Path:
    folder = PROJECTS / name
    folder.mkdir(parents=True)
    git(folder, "init", "-q", "-b", "main")
    names = list(files)
    for i, subject in enumerate(commits):
        for file in names[i :: len(commits)]:
            put(folder / file, files[file])
        git(folder, "add", "-A")
        git(folder, "commit", "-q", "--allow-empty", "-m", subject)
    if branch:
        git(folder, "switch", "-q", "-c", branch)
    for file, text in later.items():
        put(folder / file, text)
    return folder


def spec(
    name: str,
    app: str,
    folder: Path,
    status: str,
    title: str,
    banner: str,
    subtitle: str,
    lines: list[str],
    doing: str = "",
    record: str = "",
    fields: Json | None = None,
) -> Json:
    data = {
        "app": app,
        "folder": str(folder),
        "status": status,
        "title": title,
        "banner": banner,
        "subtitle": subtitle,
        "screen": lines,
        "doing": doing or "Working",
        "record": record,
        "record_fields": fields or {},
    }
    put(SPECS / f"{name}.json", json.dumps(data, ensure_ascii=False, indent=1))
    return {"name": name, "folder": str(folder), "title": title}


def claude_spec(
    name: str, one: Claude, status: str, title: str, lines: list[str], doing: str = "", started: float = 90
) -> Json:
    with one.path.open("a", encoding="utf-8", newline="\n") as transcript:
        _ = transcript.write(_line({"type": "custom-title", "customTitle": title, "sessionId": one.id}))
    label = _NAMES[one.model]
    fields: Json = {
        "sessionId": one.id,
        "cwd": str(one.folder),
        "name": title,
        "nameSource": "user",
        "kind": "interactive",
        "status": {"working": "busy"}.get(status, "idle"),
        "startedAt": int((NOW - started * 60) * 1000),
    }
    return spec(
        name,
        "claude-code",
        one.folder,
        status,
        title,
        "✻ Claude Code",
        f"{label} · ~/projects/{one.folder.name}",
        lines,
        doing,
        str(HOME / ".claude" / "sessions" / "{pid}.json"),
        fields,
    )


RETRY = '''"""Fetch tide tables, and try again when the harbour's server is slow."""

import time

import httpx

ATTEMPTS = 5


def fetch(station: str) -> Json:
    for attempt in range(ATTEMPTS):
        try:
            return httpx.get(f"https://tides.example/{station}", timeout=10).json()
        except httpx.TransportError:
            time.sleep(2**attempt)
    raise RuntimeError(f"no answer for {station}")
'''


def desk(name: str, folder: Path, questions: int) -> None:
    """What a project's decision page says is waiting, in the form plan-conveyor's desk writes."""
    subject = {"topic": "", "title": "Before the next release", "questions": questions, "blocking": 0, "put_off": 0}
    put(
        HOME / ".local" / "state" / "plan-conveyor" / "desk" / name / "waiting.json",
        json.dumps(
            {"schema": "desk-waiting/1", "repo": str(folder), "title": name, "private": False, "subjects": [subject]}
        ),
    )


def build() -> list[tuple[str, list[Json]]]:
    put(
        HOME / ".gitconfig",
        "[user]\n\tname = Demo\n\temail = demo@example.com\n[init]\n\tdefaultBranch = main\n[core]\n\tautocrlf = false\n[commit]\n\tgpgsign = false\n",
    )
    tide = project(
        "tidepool",
        {
            "README.md": "# tidepool\n\nTide tables for small harbours.\n",
            "pyproject.toml": '[project]\nname = "tidepool"\nversion = "1.4.0"\n',
            "src/tidepool/fetch.py": RETRY.replace("ATTEMPTS = 5", "ATTEMPTS = 1"),
            "src/tidepool/store.py": "def save(rows):\n    ...\n",
            "tests/test_fetch.py": "def test_fetch():\n    ...\n",
        },
        ["Tide tables for one harbour", "Keep what was fetched", "Tests for the fetcher"],
        "fix/slow-harbours",
        {
            "src/tidepool/fetch.py": RETRY,
            "tests/test_fetch.py": "def test_it_tries_again():\n    ...\n\n\ndef test_it_gives_up():\n    ...\n",
        },
    )
    lamp = project(
        "lantern-post",
        {
            "README.md": "# lantern-post\n\nA letter box for the village.\n",
            "package.json": '{ "name": "lantern-post", "version": "0.9.2" }\n',
            "src/inbox.js": "export const inbox = [];\n",
            "src/send.js": "export function send() {}\n",
        },
        ["An inbox", "Letters can be sent"],
        "feature/read-receipts",
        {"src/inbox.js": "export const inbox = [];\nexport const unread = () => inbox.filter((one) => !one.read);\n"},
    )
    crane = project(
        "paper-crane",
        {
            "README.md": "# paper-crane\n\nFold any PDF into a booklet.\n",
            "Cargo.toml": '[package]\nname = "paper-crane"\nversion = "2.0.0"\n',
            "src/main.rs": "fn main() {}\n",
        },
        ["Fold a page", "Fold a whole book"],
        None,
        {},
    )

    big = Claude("tide-main", tide, OPUS, 74)
    _ = big.ask("Some harbours answer slowly and the nightly import dies. Find out why and make it survive.")
    _ = big.call("Read", RETRY, file_path=str(tide / "src/tidepool/fetch.py"))
    _ = big.call(
        "Bash",
        "2026-12-22 02:14 ERROR ReadTimeout station=skerry\n2026-12-22 02:14 import aborted after 1 attempt\n",
        command="rg -n 'ReadTimeout|aborted' logs/import.log | tail -5",
        description="Look for what the import died of",
    )
    _ = big.call(
        "Bash",
        "E   httpx.ReadTimeout\n1 failed, 11 passed in 2.31s",
        command="uv run pytest -q",
        description="Run the tests with a slow server",
        error=True,
        wait=1.2,
    )
    _ = big.call(
        "Edit",
        "ok",
        file_path=str(tide / "src/tidepool/fetch.py"),
        old_string="ATTEMPTS = 1",
        new_string="ATTEMPTS = 5",
    )
    _ = big.call("Bash", "12 passed in 1.98s", command="uv run pytest -q", description="Run the tests again", wait=0.8)
    _ = big.say(
        "The import gave up after **one** slow answer. It now tries five times, waiting longer each time, and all 12 tests pass.\n\n- `fetch.py`: five attempts instead of one\n- `test_fetch.py`: a server that is slow twice, and one that never answers"
    )
    _ = big.ask("Good. Now check every other harbour for the same thing, and the docs.", 22)
    _ = big.call("Grep", "src/tidepool/store.py:14\nsrc/tidepool/moon.py:31", pattern="httpx.get", path="src")
    _ = big.call(
        "Edit",
        "ok",
        file_path=str(tide / "src/tidepool/moon.py"),
        old_string="httpx.get(url)",
        new_string="fetch(station)",
    )
    _ = big.call(
        "Agent",
        "Started in the background",
        description="Check the 214 harbours",
        prompt="Ask every harbour once and list the slow ones.",
        subagent_type="general-purpose",
    )
    big.subagent(
        "harbours",
        "Check the 214 harbours",
        SONNET,
        6,
        "Ask every harbour once and list the slow ones.",
        [
            (
                "Bash",
                {"command": "uv run tidepool probe --all --slow 5", "description": "Ask every harbour once"},
                "214 asked, 9 slow",
            ),
            ("Read", {"file_path": str(tide / "src/tidepool/stations.toml")}, "[skerry]"),
        ],
        None,
    )
    _ = big.call(
        "Agent",
        "Started in the background",
        description="Read the docs for old advice",
        prompt="Find what the docs say about failed imports.",
        subagent_type="Explore",
    )
    big.subagent(
        "docs",
        "Read the docs for old advice",
        HAIKU,
        4,
        "Find what the docs say about failed imports.",
        [("Grep", {"pattern": "import fails", "path": "docs"}, "docs/ops.md:12")],
        None,
    )
    big.save()
    saved_status(big, "high", 6.42, 46, 38, 21)

    small = Claude("tide-docs", tide, HAIKU, 41)
    _ = small.ask("Is the moon table right for leap years?")
    _ = small.call(
        "Bash",
        "29 rows for February 2028",
        command="uv run tidepool moon --year 2028 --month 2",
        description="Print February of a leap year",
    )
    _ = small.say("Yes. February 2028 has 29 rows, and each matches the almanac.")
    small.save()
    saved_status(small, "medium", 0.09, 8, 38, 21)

    ask = Claude("lamp-main", lamp, SONNET, 33)
    _ = ask.ask("Add read receipts to the inbox.")
    _ = ask.call("Read", "export const inbox = [];", file_path=str(lamp / "src/inbox.js"))
    _ = ask.call(
        "Edit",
        "ok",
        file_path=str(lamp / "src/inbox.js"),
        old_string="export const inbox = [];",
        new_string="export const inbox = [];\nexport const unread = () => inbox.filter((one) => !one.read);",
    )
    _ = ask.call("Bash", "✔ 18 tests passed", command="npm test", description="Run the tests")
    _ = ask.say(
        "The inbox now knows which letters are unread, and all 18 tests pass.\n\nShould the sender see when a letter was read, or only that it was?"
    )
    ask.save()
    saved_status(ask, "medium", 1.18, 19, 38, 21)

    fold = Claude("crane-main", crane, OPUS, 58)
    _ = fold.ask("Release 2.1.0 once everything is green.")
    _ = fold.call(
        "Bash", "test result: ok. 41 passed", command="cargo test --release", description="Run every test", wait=2
    )
    _ = fold.call(
        "Bash", "paper-crane 2.1.0 packaged", command="cargo package --allow-dirty", description="Package the release"
    )
    fold.save()
    saved_status(fold, "xhigh", 3.05, 31, 38, 21)

    codex_id = "0199b7a2-5c1e-7d10-9a77-" + sid("codex")[-12:]
    codex_rows = codex(codex_id, lamp)
    stamp = datetime.fromtimestamp(NOW - 25 * 60, UTC).astimezone()
    put(
        HOME
        / ".codex"
        / "sessions"
        / stamp.strftime("%Y/%m/%d")
        / f"rollout-{stamp.strftime('%Y-%m-%dT%H-%M-%S')}-{codex_id}.jsonl",
        codex_rows,
    )

    copilot_id = sid("copilot")
    copilot(copilot_id, crane)
    desk("tidepool", tide, questions=3)
    desk("lantern-post", lamp, questions=1)

    return [
        (
            "tidepool",
            [
                claude_spec(
                    "tide-main",
                    big,
                    "working",
                    "Survive slow harbours",
                    [
                        "> Good. Now check every other harbour for the same thing, and the docs.",
                        "",
                        "* Two more places fetch without trying again. I'll move both to the same function.",
                        "",
                        '$ Search(pattern: "httpx.get", path: "src")',
                        "~ Found 2 files",
                        "",
                        "$ Update(src/tidepool/moon.py)",
                        "- httpx.get(url)",
                        "+ fetch(station)",
                        "",
                        "$ Agent(Check the 214 harbours)",
                        "~ Running in the background",
                        "",
                        "$ Agent(Read the docs for old advice)",
                        "~ Running in the background",
                    ],
                    "Checking the harbours",
                ),
                claude_spec(
                    "tide-docs",
                    small,
                    "idle",
                    "Moon table, leap years",
                    [
                        "> Is the moon table right for leap years?",
                        "",
                        "$ Bash(uv run tidepool moon --year 2028 --month 2)",
                        "~ 29 rows for February 2028",
                        "",
                        "* Yes. February 2028 has 29 rows, and each matches the almanac.",
                    ],
                ),
            ],
        ),
        (
            "lantern-post",
            [
                claude_spec(
                    "lamp-main",
                    ask,
                    "idle",
                    "Read receipts",
                    [
                        "> Add read receipts to the inbox.",
                        "",
                        "$ Update(src/inbox.js)",
                        "+ export const unread = () => inbox.filter((one) => !one.read);",
                        "",
                        "$ Bash(npm test)",
                        "~ 18 tests passed",
                        "",
                        "* The inbox now knows which letters are unread, and all 18 tests pass.",
                        "",
                        "* Should the sender see when a letter was read, or only that it was?",
                    ],
                ),
                spec(
                    "lamp-codex",
                    "codex",
                    lamp,
                    "working",
                    "Postcards",
                    ">_ OpenAI Codex",
                    "gpt-6-sol high · ~/projects/lantern-post",
                    [
                        "> Let people send postcards with a picture",
                        "",
                        "* I'll add a picture field to the letter and keep old letters readable.",
                        "",
                        "$ Edited src/send.js (+24 -3)",
                        "$ Ran npm test",
                        "~ 19 passed",
                    ],
                    "Resizing pictures",
                ),
            ],
        ),
        (
            "paper-crane",
            [
                claude_spec(
                    "crane-main",
                    fold,
                    "blocked",
                    "Release 2.1.0",
                    [
                        "> Release 2.1.0 once everything is green.",
                        "",
                        "$ Bash(cargo test --release)",
                        "~ test result: ok. 41 passed",
                        "",
                        "$ Bash(cargo package)",
                        "~ paper-crane 2.1.0 packaged",
                        "",
                        "? Bash command",
                        ". git push origin v2.1.0",
                        "",
                        "? Do you want to proceed?",
                        ". ❯ 1. Yes",
                        ".   2. No, and tell Claude what to do differently",
                    ],
                ),
                spec(
                    "crane-copilot",
                    "copilot",
                    crane,
                    "idle",
                    "Booklet margins",
                    "GitHub Copilot",
                    "gpt-6-luna medium · ~/projects/paper-crane",
                    [
                        "> Why is the inner margin too small on page 1?",
                        "",
                        "* The first sheet is folded outside the others, so it needs 2 mm more. I changed `margins.rs` and the preview is right now.",
                    ],
                    "",
                    str(HOME / ".copilot" / "session-state" / copilot_id / "inuse.{pid}.lock"),
                ),
            ],
        ),
    ]


def codex(session: str, folder: Path) -> str:
    at = [NOW - 25 * 60]

    def row(kind: str, payload: Json, wait: float = 20) -> str:
        at[0] = min(at[0] + wait, NOW - 5)
        return (
            json.dumps(
                {
                    "timestamp": datetime.fromtimestamp(at[0], UTC).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
                    "type": kind,
                    "payload": payload,
                },
                separators=(",", ":"),
            )
            + "\n"
        )

    def item(kind: str, **fields: object) -> str:
        ms = int(at[0] * 1000)
        return row(
            "event_msg",
            {
                "type": "item_completed",
                "item": {"type": kind, **fields},
                "started_at_ms": ms,
                "completed_at_ms": ms + 9000,
            },
        )

    def used(key: str, read: int) -> str:
        return row(
            "token_usage_record",
            {
                "response_id": key,
                "model": "gpt-6-sol",
                "usage": {
                    "input_tokens": read + 3000,
                    "cached_input_tokens": read,
                    "cache_write_input_tokens": 0,
                    "output_tokens": 800,
                },
            },
        )

    limits = {
        "limit_id": "codex",
        "primary": {"used_percent": 22, "window_minutes": 300, "resets_at": int(NOW + 3 * 3600)},
        "secondary": {"used_percent": 57, "window_minutes": 10080, "resets_at": int(NOW + 2 * 86400)},
    }
    return "".join(
        [
            row("session_meta", {"id": session, "cwd": str(folder), "source": "cli"}),
            row("event_msg", {"type": "task_started", "model_context_window": 272_000}),
            row("turn_context", {"model": "gpt-6-sol", "effort": "high", "cwd": str(folder)}),
            item(
                "UserMessage", id="u1", content=[{"type": "text", "text": "Let people send postcards with a picture"}]
            ),
            used("r1", 9000),
            item(
                "AgentMessage",
                id="m1",
                content=[
                    {"type": "Text", "text": "I'll add a picture field to the letter and keep old letters readable."}
                ],
                phase="commentary",
            ),
            item(
                "FileChange",
                id="c1",
                changes={
                    str(folder / "src/send.js"): {
                        "type": "update",
                        "unified_diff": "@@ -1 +1,2 @@\n-export function send() {}\n+export function send(letter) {}\n+export function postcard(picture) {}\n",
                        "move_path": None,
                    }
                },
                status="completed",
                stdout="",
                stderr="",
            ),
            item(
                "CommandExecution",
                id="c2",
                command=["/bin/bash", "-lc", "npm test"],
                parsed_cmd=[{"type": "unknown", "cmd": "npm test"}],
                status="completed",
                aggregated_output="19 passed",
                exit_code=0,
            ),
            used("r2", 21_000),
            row("event_msg", {"type": "token_count", "info": {"model_context_window": 272_000}, "rate_limits": limits}),
        ]
    )


def copilot(session: str, folder: Path) -> None:
    where = HOME / ".copilot" / "session-state" / session
    rows: list[str] = []
    at = [NOW - 48 * 60]

    def row(kind: str, data: Json) -> None:
        at[0] += 25
        rows.append(
            json.dumps(
                {
                    "type": kind,
                    "data": data,
                    "id": f"r{len(rows)}",
                    "timestamp": datetime.fromtimestamp(at[0], UTC).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
                    "parentId": None,
                },
                separators=(",", ":"),
            )
            + "\n"
        )

    row("session.start", {"sessionId": session, "context": {"cwd": str(folder)}})
    row("user.message", {"content": "Why is the inner margin too small on page 1?"})
    row(
        "session.usage_record",
        {
            "usage": {
                "model": "gpt-6-luna",
                "reasoningEffort": "medium",
                "inputTokens": 21_000,
                "cacheReadTokens": 14_000,
                "cacheWriteTokens": 100,
                "outputTokens": 700,
                "maxPromptTokens": 200_000,
                "copilotUsage": {"totalNanoAiu": 9_000_000_000},
            }
        },
    )
    row(
        "tool.execution_start",
        {"toolCallId": "c1", "toolName": "view", "arguments": {"path": str(folder / "src/margins.rs")}},
    )
    row(
        "tool.execution_complete",
        {"toolCallId": "c1", "success": True, "result": {"content": "const INNER: f32 = 8.0;"}},
    )
    row(
        "assistant.message",
        {
            "content": "The first sheet is folded outside the others, so it needs 2 mm more. I changed `margins.rs` and the preview is right now.",
            "toolRequests": [],
        },
    )
    put(where / "events.jsonl", "".join(rows))
    put(where / "workspace.yaml", f"id: {session}\ncwd: {folder}\nname: Booklet margins\n")


def _copy(source: Path, target: Path) -> None:
    _ = shutil.copytree(
        source, target, dirs_exist_ok=True, ignore=shutil.ignore_patterns("data", "node_modules", "__pycache__")
    )


# When each agent last changed its state, in minutes ago, in the order they are opened.
_CHANGED = (("working", 2), ("idle", 38), ("idle", 30), ("working", 1), ("blocked", 4), ("idle", 46))


def install_mods() -> None:
    """This repository's mods, layout and themes as they stand, and the state of somebody who has worked for an hour."""
    for mod in sorted((_SOURCE / "mods").iterdir()):
        _copy(mod, APP / "mods" / mod.name)
    for mod in ("tsukimori-sidebar", "tsukimori-clearing"):
        put(
            APP / "mods" / mod / "views" / "creature.js",
            (_SOURCE / "shared" / "creature.js").read_text(encoding="utf-8"),
        )
    for other in _OTHERS:
        if (_REAL_MODS / other).is_dir():
            _copy(_REAL_MODS / other, APP / "mods" / other)
    for folder in ("layouts", "themes"):
        _copy(_SOURCE / folder, APP / folder)
    seen = cast(list[str], json.loads((APP / "seen.json").read_text(encoding="utf-8")))
    put(APP / "seen.json", json.dumps(sorted({*seen, *(p.name for p in (APP / "mods").iterdir())})))
    changes = {f"t{i}": {"s": state, "at": int((NOW - ago * 60) * 1000)} for i, (state, ago) in enumerate(_CHANGED, 1)}
    put(
        APP / "shared.json",
        json.dumps({"frame.welcomed": "finished", "layout": "estro", "tsukimori-sidebar.agent-changes": changes}),
    )
    settings = cast(Json, json.loads((APP / "settings.json").read_text(encoding="utf-8")))
    put(
        APP / "settings.json",
        json.dumps(settings | {"zoom": 1.0, "sounds": {"enabled": False}, "telemetry": False, "appearance": "dark"}),
    )


def set_appearance(appearance: str) -> None:
    """Light or dark, whatever the system says. Herdr reads its settings again when they change."""
    settings = cast(Json, json.loads((APP / "settings.json").read_text(encoding="utf-8")))
    put(APP / "settings.json", json.dumps(settings | {"appearance": appearance}))
    time.sleep(1)


def open_agents(spaces: Sequence[tuple[str, list[Json]]]) -> None:
    do("layout.switch", {"name": "estro"})
    # Not the `python` of a virtual environment: on Windows that one only starts the real one, and Herdr would show its folder.
    python = str(getattr(sys, "_base_executable", sys.executable))
    for name, agents in spaces:
        for i, one in enumerate(agents):
            start = {"folder": one["folder"], "argv": [python, str(_AGENT), str(SPECS / f"{one['name']}.json")]}
            if i == 0:
                do("space.new", start | {"name": name, "tab": one["title"]})
            else:
                do("tab.new", start | {"name": one["title"]})
            time.sleep(0.4)


def save_as_before_the_reboot() -> None:
    """Two spaces that a restart of the computer took away, as herdr-sessions would have saved them."""
    before = datetime.now().astimezone() - timedelta(seconds=since_boot() + 600)
    spaces: list[Json] = []
    for space, tabs in (
        ("moss-garden", ("Water the ferns", "Sort the seeds")),
        ("night-train", ("Timetable for winter",)),
    ):
        folder = str(PROJECTS / space)
        made: list[Json] = []
        for tab in tabs:
            one = Claude(tab, Path(folder), SONNET, 300)
            _ = one.ask(f"{tab}, please.").say("Done.")
            one.save()
            pane = {
                "direction": "right",
                "terminal": f"t{90 + len(made)}",
                "live": True,
                "argv": ["claude"],
                "cwd": folder,
                "claude": {"session": one.id, "name": tab, "cwd": folder},
            }
            made.append({"id": f"tb{sid(tab)[:8]}", "name": tab, "panes": [pane]})
        spaces.append({"id": f"sp{sid(space)[:8]}", "name": space, "folder": folder, "tabs": made})
        Path(folder).mkdir(parents=True, exist_ok=True)
    folder = HOME / ".local" / "state" / "herdr-sessions" / "snapshots"
    put(
        folder / f"{before:%Y%m%dT%H%M%S}.json",
        json.dumps({"taken": before.isoformat(timespec="seconds"), "doc_version": 6, "spaces": spaces}),
    )
