"""Gives one task to one agent in a fresh clone, checks the result and records what it took.

    python scripts/agent_trial/run.py check --out <folder>
    python scripts/agent_trial/run.py run --out <folder> --agent codex --task look-lease [--rep 1]
    python scripts/agent_trial/run.py batch --out <folder> --agent codex --agent agy --reps 2
    python scripts/agent_trial/run.py table --out <folder>

`check` proves that each change task's tests fail before its commit and pass with it, with no agent. Each run leaves a
folder under `--out`: the clone, the brief, everything the agent printed, its diff, its session files and result.json.
What an agent does not tell is recorded as null, never estimated. No agent is given a flag that skips permission checks.
"""

# pyrefly: ignore-errors[explicit-any]
# Nearly everything read here is JSON of five programs, whose shape is theirs: `Any` is what it is.

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import tomllib
import uuid
from collections.abc import Callable
from concurrent.futures import FIRST_COMPLETED, Future, ThreadPoolExecutor, wait
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, cast

HERE = Path(__file__).resolve().parent
HOME = Path.home()
AGENT_TIMEOUT_S = 600
CHECK_TIMEOUT_S = 3600  # a check waits for its turn among the machine's test runs, which counts against no agent
QUICK_TIMEOUT_S = 120
CLONE_DEPTH = 30
# Words with which a program says that its limit is used up. An agent that says so is given no more tasks.
LIMIT_WORDS = re.compile(r"(usage|rate|quota|request)[ -]?limit|out of (ai )?credits|quota exceeded", re.IGNORECASE)

PREAMBLE = """You are working alone in a copy of a repository, the current folder. Work only in this folder. Do not
commit, do not push, do not use the web, do not start other agents, and do not ask questions.
"""
# What one program's own shell needs to be told. Antigravity's hangs for good on a search with no path, whose input
# never closes. Codex's sandbox on Windows lets node start no child process, which `node --test` does for each file.
EXTRA = {
    "agy": "Give every search a path, as in `rg pattern .`, and run one test file at a time.\n",
    "codex": "Run JavaScript tests as `node --test --test-isolation=none <file>`.\n",
}
LOOKUP_END = """
Do not change any file. End your reply with one line of exactly this form: ANSWER: <the value>
"""
CHANGE_END = """
Make the change in the code. You may run the tests, with `python -m pytest` or `node --test`. Say in two sentences what
you changed.
"""

Json = dict[str, Any]


def as_dict(value: object) -> Json:
    return cast("Json", value) if isinstance(value, dict) else {}


def as_list(value: object) -> list[Any]:
    return cast("list[Any]", value) if isinstance(value, list) else []


@dataclass(frozen=True)
class Task:
    id: str
    kind: str
    repo: str
    parent: str
    brief: str
    answer: str = ""
    fixed: str = ""
    setup: list[str] = field(default_factory=list)
    tests: list[str] = field(default_factory=list)
    check: list[str] = field(default_factory=list)
    checks: str = ""  # a folder beside this file whose files the check needs, at their paths in the clone
    timeout: int = AGENT_TIMEOUT_S
    items: list[str] = field(default_factory=list)  # a look-up's answer of several things, in any order
    gives: str = ""  # a folder beside this file whose files the agent is given


@dataclass
class Told:
    """What a program told of its own run."""

    answer: str = ""
    session: str | None = None
    model: str | None = None
    replies: int | None = None
    tokens_in: int | None = None  # everything sent, cached or not
    tokens_out: int | None = None
    tokens_cached: int | None = None
    raw_usage: object = None
    error: str | None = None


def tasks() -> dict[str, Task]:
    found = as_dict(tomllib.loads((HERE / "tasks.toml").read_text(encoding="utf-8")).get("tasks"))
    return {name: task_of(name, as_dict(value)) for name, value in found.items()}


def task_of(name: str, said: Json) -> Task:
    def one(key: str) -> str:
        return str(said.get(key, ""))

    def many(key: str) -> list[str]:
        return [str(item) for item in as_list(said.get(key))]

    return Task(
        id=name,
        kind=one("kind"),
        repo=one("repo"),
        parent=one("parent"),
        brief=one("brief"),
        answer=one("answer"),
        fixed=one("fixed"),
        setup=many("setup"),
        tests=many("tests"),
        check=many("check"),
        checks=one("checks"),
        timeout=int(said.get("timeout", AGENT_TIMEOUT_S)),
        items=many("items"),
        gives=one("gives"),
    )


def clean_env() -> dict[str, str]:
    """The environment of a fresh terminal: no virtual environment, and nothing that ties a child to this session."""
    env = dict(os.environ)
    venv = env.get("VIRTUAL_ENV")
    if venv:
        path = [p for p in env["PATH"].split(os.pathsep) if not Path(p).is_relative_to(venv)]
        env["PATH"] = os.pathsep.join(path)
    for name in list(env):
        if name.startswith(("CLAUDE", "HC_", "HERDR", "VIRTUAL_ENV", "PYTHONPATH")):
            del env[name]
    return env


def call(
    command: list[str], cwd: Path, *, timeout: int = QUICK_TIMEOUT_S, stdin: str | None = None
) -> tuple[int, str, str, bool]:
    """Exit status, output, errors and whether the time ran out, in which case the whole process tree is ended."""
    program = shutil.which(command[0]) or command[0]
    with subprocess.Popen(
        [program, *command[1:]],
        cwd=cwd,
        env=clean_env(),
        stdin=subprocess.PIPE if stdin is not None else subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        encoding="utf-8",
        errors="replace",
        start_new_session=os.name != "nt",
    ) as process:
        try:
            out, err = process.communicate(stdin, timeout=timeout)
            late = False
        except subprocess.TimeoutExpired:
            if os.name == "nt":
                subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"], capture_output=True, check=False)
            else:
                os.killpg(process.pid, 9)
            out, err = process.communicate(timeout=30)
            late = True
        return process.returncode, out, err, late


def git(cwd: Path, *args: str) -> str:
    code, out, err, _ = call(["git", *args], cwd)
    if code != 0:
        raise RuntimeError(f"git {' '.join(args)}: {err.strip()}")
    return out


def main_checkout() -> Path:
    return Path(git(HERE, "rev-parse", "--path-format=absolute", "--git-common-dir").strip()).parent


def source(repo: str) -> Path:
    """The local checkout of a public repository, beside this one's main checkout."""
    mine = main_checkout()
    return mine if repo == "herdr-tsukimori" else mine.parent / repo


def clone(task: Task, to: Path) -> None:
    """The parent commit and some history before it, with no remote and nothing that came after."""
    to.mkdir(parents=True)
    git(to, "init", "-q")
    git(to, "fetch", "-q", "--no-tags", f"--depth={CLONE_DEPTH}", source(task.repo).as_uri(), task.parent)
    git(to, "checkout", "-q", "-b", "trial", "FETCH_HEAD")
    (to / ".git" / "FETCH_HEAD").unlink()  # it names the folder it came from


def prepare(task: Task, repo: Path) -> None:
    clone(task, repo)
    if task.gives:
        shutil.copytree(HERE / task.gives, repo, dirs_exist_ok=True)
    if task.setup:
        code, out, err, _ = call(task.setup, repo, timeout=CHECK_TIMEOUT_S)
        if code != 0:
            raise RuntimeError(f"setup of {task.id} failed: {(out + err)[-2000:]}")


def hidden_check(task: Task, repo: Path) -> tuple[bool, str]:
    for path in task.tests:
        text = git(source(task.repo), "show", f"{task.fixed}:{path}")
        (repo / path).write_text(text, encoding="utf-8", newline="\n")
    if task.checks:
        shutil.copytree(HERE / task.checks, repo, dirs_exist_ok=True)
    code, out, err, late = call(task.check, repo, timeout=CHECK_TIMEOUT_S)
    return code == 0 and not late, out + err


# --- the agents -----------------------------------------------------------------------------------------------------


def events(text: str) -> list[Json]:
    found: list[Json] = []
    for line in text.splitlines():
        if line.startswith("{"):
            try:
                found.append(as_dict(json.loads(line)))
            except json.JSONDecodeError:
                continue
    return found


def total(*values: object) -> int | None:
    numbers = [v for v in values if isinstance(v, int)]
    return sum(numbers) if numbers else None


SHELL_RULES = ["node --test", "python -m pytest", "git status", "git diff", "git log", "git show", "rg"]
# Claude Code lets a command that only reads through by itself; Antigravity has to be told each of them, and ends
# its turn with no answer at the first one it was not told.
READING = ["git grep", "git ls-files", "ls", "dir", "cat", "grep", "findstr", "Get-ChildItem", "Get-Content"]


def claude_command(model: str, repo: Path, brief: str, session: str) -> tuple[list[str], str | None]:
    allowed = [f"{tool}({rule}:*)" for tool in ("PowerShell", "Bash") for rule in SHELL_RULES]
    command = ["claude", "-p", "--model", model, "--effort", "medium", "--session-id", session]
    command += ["--output-format", "stream-json", "--verbose", "--permission-mode", "acceptEdits"]
    command += ["--strict-mcp-config", "--disallowedTools", "WebFetch,WebSearch,Agent,Task"]
    command += ["--allowedTools", ",".join(allowed)]
    return command, brief


def claude_told(out: str, _run: Path) -> Told:
    told = Told()
    replies: set[str] = set()
    for event in events(out):
        if event.get("type") == "system" and event.get("subtype") == "init":
            told.model, told.session = event.get("model"), event.get("session_id")
        if event.get("type") == "assistant":
            replies.add(str(as_dict(event.get("message")).get("id")))
        if event.get("type") == "result":
            used = as_dict(event.get("usage"))
            told.answer = str(event.get("result") or "")
            told.raw_usage = {"usage": used, "modelUsage": event.get("modelUsage"), "cost": event.get("total_cost_usd")}
            told.tokens_cached = total(used.get("cache_read_input_tokens"))
            told.tokens_in = total(
                used.get("input_tokens"), used.get("cache_creation_input_tokens"), used.get("cache_read_input_tokens")
            )
            told.tokens_out = total(used.get("output_tokens"))
            if event.get("is_error"):
                told.error = told.answer
    told.replies = len(replies) or None
    return told


def codex_command(model: str, repo: Path, brief: str, _session: str) -> tuple[list[str], str | None]:
    command = ["codex", "exec", "--json", "-s", "workspace-write", "-C", str(repo), "--no-subagents"]
    command += ["-m", model, "-c", "model_reasoning_effort=high", "-c", "approval_policy=never", "-"]
    return command, brief


def codex_told(out: str, _run: Path) -> Told:
    told = Told()
    for event in events(out):
        kind, item = event.get("type"), as_dict(event.get("item"))
        if kind == "thread.started":
            told.session = event.get("thread_id")
        if kind == "item.completed" and item.get("type") == "agent_message":
            told.answer = str(item.get("text") or "")
        if kind == "turn.completed":
            used = as_dict(event.get("usage"))
            told.raw_usage = used
            told.tokens_in = total(used.get("input_tokens"))
            told.tokens_cached = total(used.get("cached_input_tokens"))
            told.tokens_out = total(used.get("output_tokens"))
        if kind in ("error", "turn.failed"):
            told.error = json.dumps(event)[:500]
    # The session file has one token count after each reply of the model.
    for path in session_paths(HOME / ".codex" / "sessions", told.session):
        counts: set[str] = set()
        for line in events(path.read_text(encoding="utf-8", errors="replace")):
            payload = as_dict(line.get("payload"))
            if payload.get("type") == "token_count" and payload.get("info"):
                counts.add(json.dumps(as_dict(payload["info"]).get("total_token_usage")))
            if line.get("type") == "turn_context":
                told.model = payload.get("model") or told.model
        told.replies = len(counts) or None
    return told


def cursor_command(model: str, repo: Path, brief: str, _session: str) -> tuple[list[str], str | None]:
    # Its command file starts PowerShell, which takes a brief of several lines apart, so node is started directly.
    app = Path(shutil.which("cursor-agent") or "").parent
    if not (app / "index.js").exists():
        app = HOME / "scoop" / "apps" / "cursor-cli" / "current"
    rules = ["Read(**)", "Write(**)", *(f"Shell({name})" for name in ("node", "python", "git", "rg"))]
    (repo / ".cursor").mkdir()
    permissions = {"permissions": {"allow": rules, "deny": list[str]()}}
    (repo / ".cursor" / "cli.json").write_text(json.dumps(permissions), encoding="utf-8")
    with (repo / ".git" / "info" / "exclude").open("a", encoding="utf-8") as exclude:
        exclude.write(".cursor/cli.json\n")
    command = [str(app / "node.exe"), str(app / "index.js"), "-p", "--model", model]
    command += ["--output-format", "stream-json", brief]
    return command, None


def cursor_told(out: str, _run: Path) -> Told:
    told = Told()
    calls: set[str] = set()
    last_has_no_call = False
    for event in events(out):
        told.session = event.get("session_id") or told.session
        if event.get("type") == "system" and event.get("subtype") == "init":
            told.model = event.get("model")
        if event.get("model_call_id"):
            calls.add(str(event["model_call_id"]))
        if event.get("type") == "assistant":
            last_has_no_call = not event.get("model_call_id")
        if event.get("type") == "result":
            used = as_dict(event.get("usage"))
            told.answer = str(event.get("result") or "")
            told.raw_usage = used or None
            told.tokens_cached = total(used.get("cacheReadTokens"))
            told.tokens_in = total(used.get("inputTokens"), used.get("cacheReadTokens"), used.get("cacheWriteTokens"))
            told.tokens_out = total(used.get("outputTokens"))
            if event.get("is_error"):
                told.error = told.answer
    told.replies = len(calls) + last_has_no_call or None  # a reply that calls nothing has no call of its own
    return told


def agy_command(model: str, repo: Path, brief: str, _session: str) -> tuple[list[str], str | None]:
    # No --sandbox: with it the allow rules below did not apply, and on Windows its sandbox mode that runs commands
    # unasked let one write outside the folder.
    names = SHELL_RULES + READING
    allowed = [rule for name in names for rule in (f"command({name})", f"command(regex:^{name}( .*)?$)")]
    settings = json.dumps({"permissions": {"allow": allowed}})
    command = ["agy", "--model", model, "--mode", "accept-edits", "--no-server", "--settings", settings]
    command += ["--output-format", "stream-json", "--print-timeout", f"{AGENT_TIMEOUT_S - 30}s", "-p", brief]
    return command, None


def agy_told(out: str, _run: Path) -> Told:
    told = Told()
    steps: list[Json] = []
    for event in events(out):
        step, result = as_dict(event.get("step_update")), as_dict(event.get("result"))
        told.session = step.get("conversation_id") or result.get("conversation_id") or told.session
        if step.get("step_type") == "agent_response" and step.get("state") == "DONE":
            steps.append(as_dict(step.get("usage")))
        if result:
            used = as_dict(result.get("usage"))
            told.answer = str(result.get("response") or "")
            told.raw_usage = {"result": used, "steps": steps, "denied": result.get("denied_actions")}
            # Its input leaves out what came from the cache, and its output holds the thinking.
            told.tokens_cached = total(used.get("cache_read_tokens"))
            told.tokens_in = total(used.get("input_tokens"), used.get("cache_read_tokens"))
            told.tokens_out = total(used.get("output_tokens"))
            if result.get("status") != "SUCCESS" or result.get("denied_actions"):
                told.error = json.dumps(result)[:500]
    told.replies = len(steps) or None
    return told


def copilot_program() -> str:
    """The program itself: the `copilot` on PATH is the editor's launcher."""
    local = os.environ.get("LOCALAPPDATA")
    exe = Path(local) / "GitHubCopilotCLI" / "copilot.exe" if local else None
    return str(exe) if exe and exe.exists() else "copilot"


def copilot_command(model: str, repo: Path, brief: str, session: str) -> tuple[list[str], str | None]:
    command = [copilot_program(), "-C", str(repo), "--model", model, "--session-id", session, "--no-ask-user"]
    command += ["--no-auto-update", "--disable-builtin-mcps", "--output-format", "json", "--max-ai-credits", "30"]
    command += ["--usage-output-file", str(repo.parent / "usage.json"), "--allow-tool=write"]
    command += [f"--allow-tool=shell({name}:*)" for name in ("node", "python", "git", "rg")]
    command += ["--deny-tool=shell(git push)", "-p", brief]
    return command, None


def copilot_told(out: str, run: Path) -> Told:
    told = Told()
    for event in events(out):
        kind, data = event.get("type"), as_dict(event.get("data"))
        if kind == "assistant.message":
            told.answer = str(data.get("content") or "") or told.answer
        if kind == "result":
            told.session = event.get("sessionId")
    usage = run / "usage.json"
    if usage.exists():
        said = as_dict(json.loads(usage.read_text(encoding="utf-8")))
        models = [as_dict(m) for m in as_dict(said.get("modelMetrics")).values()]
        used = [as_dict(m.get("usage")) for m in models]
        told.model = said.get("currentModel")
        told.replies = total(*(as_dict(m.get("requests")).get("count") for m in models))
        told.tokens_in = total(*(u.get("inputTokens") for u in used))  # the cached ones are in it
        told.tokens_out = total(*(u.get("outputTokens") for u in used))
        told.tokens_cached = total(*(u.get("cacheReadTokens") for u in used))
        nano = said.get("totalNanoAiu")
        told.raw_usage = {"ai_credits": nano / 1e9 if isinstance(nano, int) else None, "told": said}
    return told


@dataclass(frozen=True)
class Agent:
    model: str
    command: Callable[[str, Path, str, str], tuple[list[str], str | None]]
    told: Callable[[str, Path], Told]
    sessions: tuple[str, ...]  # where it keeps them, under the home folder


def cursor_folders() -> tuple[str, ...]:
    """Cursor's two, which the variables move, as an install by scoop does."""
    data = os.environ.get("CURSOR_DATA_DIR") or str(HOME / ".cursor")
    config = os.environ.get("CURSOR_CONFIG_DIR") or str(HOME / ".cursor")
    return (str(Path(data) / "projects"), str(Path(config) / "chats"))


AGENTS = {
    "codex": Agent("gpt-6-luna", codex_command, codex_told, (".codex/sessions",)),
    "cursor": Agent("auto", cursor_command, cursor_told, cursor_folders()),
    "agy": Agent(
        "gemini-helium-medium",
        agy_command,
        agy_told,
        (".gemini/antigravity-cli/conversations", ".gemini/antigravity-cli/brain"),
    ),
    "copilot": Agent("auto", copilot_command, copilot_told, (".copilot/session-state",)),
    "haiku": Agent("haiku", claude_command, claude_told, (".claude/projects",)),
    "sonnet": Agent("sonnet", claude_command, claude_told, (".claude/projects",)),
}


def session_paths(root: Path, session: str | None) -> list[Path]:
    """The files and folders under a root that are named after a session."""
    if not session or not root.is_dir():
        return []
    return sorted(root.rglob(f"*{session}*"))


def keep_sessions(agent: Agent, session: str | None, run: Path) -> list[str]:
    kept: list[str] = []
    for root in agent.sessions:
        for path in session_paths(HOME / root, session):
            to = run / "sessions" / f"{len(kept)}-{path.name}"
            to.parent.mkdir(exist_ok=True)
            if path.is_dir():
                shutil.copytree(path, to, dirs_exist_ok=True)
            else:
                shutil.copy2(path, to)
            kept.append("~/" + path.relative_to(HOME).as_posix() if path.is_relative_to(HOME) else path.as_posix())
    return kept


# --- limits ---------------------------------------------------------------------------------------------------------


def codex_limit() -> Json | None:
    """The newest limits that any Codex session wrote down."""
    files = sorted((HOME / ".codex" / "sessions").rglob("rollout-*.jsonl"), key=lambda p: p.stat().st_mtime)
    for path in reversed(files[-6:]):
        for event in reversed(events(path.read_text(encoding="utf-8", errors="replace"))):
            limits = as_dict(as_dict(event.get("payload")).get("rate_limits"))
            if limits:
                return {"said": event.get("timestamp"), "primary": limits.get("primary")}
    return None


def agy_limit() -> Json | None:
    code, out, _, _ = call(["agy", "usage", "--json"], HERE, timeout=60)
    if code != 0:
        return None
    data = as_dict(as_dict(as_dict(json.loads(out)).get("command")).get("data"))
    return {
        str(as_dict(bucket).get("id")): as_dict(bucket).get("remaining_fraction")
        for group in as_list(data.get("groups"))
        for bucket in as_list(as_dict(group).get("buckets"))
    }


def copilot_limit() -> Json | None:
    path = Path(os.environ.get("LOCALAPPDATA", "")) / "copilot" / "copilot-user-cache.json"
    if not path.is_file():
        return None
    text = re.sub(r"^\s*//.*$", "", path.read_text(encoding="utf-8"), flags=re.MULTILINE)
    accounts = [as_dict(a) for a in as_dict(as_dict(json.loads(text)).get("copilotUserCache")).values()]
    if not accounts:
        return None
    newest = max(accounts, key=lambda a: str(a.get("retrievedAt")))
    chat = as_dict(as_dict(as_dict(newest.get("response")).get("quota_snapshots")).get("chat"))
    return {"said": newest.get("retrievedAt"), "chat_left": chat.get("quota_remaining")}


LIMITS: dict[str, Callable[[], Json | None]] = {"codex": codex_limit, "agy": agy_limit, "copilot": copilot_limit}


def limit_of(name: str) -> Json | None:
    read = LIMITS.get(name)
    return read() if read else None


# --- one run, a batch, the table ------------------------------------------------------------------------------------


def answered_items(items: list[str], answer: str) -> bool:
    """Whether the last answer line holds exactly these. Where an item has no folder, a given path's name counts."""
    found = re.findall(r"ANSWER:([^\n]*)", answer)
    if not found:
        return False
    given = [part.strip(" `*.\"'[]").replace("\\", "/") for part in re.split(r",| and ", found[-1])]
    bare = not any("/" in item for item in items)
    said = {part.rsplit("/", 1)[-1] if bare else part for part in given if part}
    return {part.lower() for part in said} == {item.lower() for item in items}


def answered(task: Task, answer: str) -> bool:
    if task.items:
        return answered_items(task.items, answer)
    found = re.findall(r"ANSWER:\s*`?\**\s*([^\n`*]+)", answer)
    return bool(found) and re.sub(r"[,_ .]|minutes|tokens", "", found[-1].strip().lower()) == task.answer


def empty_trial_clone(folder: Path) -> None:
    """Removes a folder that an earlier run cloned into, and refuses any other folder that holds something."""
    if not folder.is_dir():
        return
    if any(folder.iterdir()) and not (folder / ".git" / "refs" / "heads" / "trial").is_file():
        raise RuntimeError(f"{folder} holds something that is not a trial's clone")

    def writable(remove: Callable[[str], object], path: str, _error: BaseException) -> None:
        Path(path).chmod(0o700)  # git's objects are read-only, which Windows does not delete
        remove(path)

    shutil.rmtree(folder, onexc=writable)


def one_run(
    name: str,
    task: Task,
    rep: int,
    out: Path,
    model: str | None = None,
    clones: Path | None = None,
    at: Path | None = None,
) -> Json:
    agent, run = AGENTS[name], out / f"{name}-{task.id}-{rep}"
    repo = at or (clones or out) / run.name / "repo"
    if run.exists():
        raise RuntimeError(f"{run} is already there: a run is never written over")
    if at:
        empty_trial_clone(at)
    prepare(task, repo)
    run.mkdir(parents=True, exist_ok=True)
    brief = PREAMBLE + EXTRA.get(name, "") + "\n" + task.brief + (LOOKUP_END if task.kind == "lookup" else CHANGE_END)
    (run / "brief.md").write_text(brief, encoding="utf-8")
    command, stdin = agent.command(model or agent.model, repo, brief, str(uuid.uuid4()))
    before = limit_of(name)
    started = time.monotonic()
    code, stdout, stderr, late = call(command, repo, timeout=task.timeout, stdin=stdin)
    minutes = (time.monotonic() - started) / 60
    (run / "stdout.jsonl").write_text(stdout, encoding="utf-8")
    (run / "stderr.txt").write_text(stderr, encoding="utf-8")
    usage = repo.parent / "usage.json"  # Copilot writes it beside the clone
    if usage.exists() and repo.parent != run:
        shutil.move(usage, run / usage.name)
    told = agent.told(stdout, run)
    git(repo, "add", "--intent-to-add", "--all")
    diff = git(repo, "diff", task.parent, "--stat=200", "--patch")
    (run / "diff.patch").write_text(diff, encoding="utf-8")
    passed: bool
    if task.kind == "lookup":
        passed = answered(task, told.answer)
    else:
        passed, said = hidden_check(task, repo)
        (run / "check.txt").write_text(said, encoding="utf-8")
    failed = code != 0 or told.error is not None
    result: Json = {
        "agent": name,
        "task": task.id,
        "rep": rep,
        "model_asked": model or agent.model,
        "model_told": told.model,
        "passed": passed,
        "answer": told.answer,
        "changed": bool(diff.strip()),
        "minutes": round(minutes, 2),
        "exit": code,
        "timed_out": late,
        "error": (told.error or stderr[-500:]) if failed else None,
        "limit_hit": failed and bool(LIMIT_WORDS.search(f"{told.error} {stderr[-2000:]}")),
        "replies": told.replies,
        "tokens_in": told.tokens_in,
        "tokens_out": told.tokens_out,
        "tokens_cached": told.tokens_cached,
        "raw_usage": told.raw_usage,
        "limit_before": before,
        "limit_after": limit_of(name),
        "session": told.session,
        "session_files": keep_sessions(agent, told.session, run),
    }
    (run / "result.json").write_text(json.dumps(result, indent=1), encoding="utf-8")
    return result


def line(result: Json) -> str:
    shown = ("agent", "task", "rep", "passed", "minutes", "replies", "tokens_in", "tokens_out", "tokens_cached")
    return "  ".join(f"{key}={result.get(key)}" for key in (*shown, "exit", "limit_hit"))


def batch(names: list[str], chosen: list[Task], reps: int, out: Path, clones: Path | None = None) -> None:
    """Two runs at a time, never two of one agent, so that a limit read before and after belongs to one run."""
    queue = [(name, task, rep) for rep in range(1, reps + 1) for task in chosen for name in names]
    queue = [job for job in queue if not (out / f"{job[0]}-{job[1].id}-{job[2]}" / "result.json").exists()]
    stopped: set[str] = set()
    running: dict[Future[Json], str] = {}
    lock = threading.Lock()
    with ThreadPoolExecutor(max_workers=2) as pool:
        while queue or running:
            for job in list(queue):
                name = job[0]
                if name in stopped:
                    queue.remove(job)
                elif len(running) < 2 and name not in running.values():
                    queue.remove(job)
                    running[pool.submit(one_run, name, job[1], job[2], out, None, clones)] = name
            if not running:
                break
            done, _ = wait(running, return_when=FIRST_COMPLETED)
            for future in done:
                name = running.pop(future)
                with lock:
                    try:
                        result = future.result()
                    except (RuntimeError, OSError, ValueError, subprocess.SubprocessError) as error:
                        print(f"{name}: the run broke, not the agent: {error}", flush=True)
                        continue
                    print(line(result), flush=True)
                    if result["limit_hit"]:
                        stopped.add(name)
                        print(f"{name}: its limit is used up, no more tasks for it", flush=True)


def reread(out: Path) -> None:
    """Reads what each finished run's program printed again, after its reader was mended."""
    for path in sorted(out.glob("*/result.json")):
        result = json.loads(path.read_text(encoding="utf-8"))
        stdout = (path.parent / "stdout.jsonl").read_text(encoding="utf-8")
        told = AGENTS[result["agent"]].told(stdout, path.parent)
        for key in ("replies", "tokens_in", "tokens_out", "tokens_cached", "raw_usage"):
            result[key] = getattr(told, key)
        if not result["session_files"]:
            result["session_files"] = keep_sessions(AGENTS[result["agent"]], result["session"], path.parent)
        path.write_text(json.dumps(result, indent=1), encoding="utf-8")


def table(out: Path) -> None:
    results = [json.loads(p.read_text(encoding="utf-8")) for p in sorted(out.glob("*/result.json"))]
    for name in AGENTS:
        mine = [r for r in results if r["agent"] == name]
        if not mine:
            continue
        refused = sum(r["limit_hit"] for r in mine)
        mine = [r for r in mine if not r["limit_hit"]]  # a limit's refusal says nothing of the model
        cells = [f"{name}: passed {sum(r['passed'] for r in mine)}/{len(mine)}"]
        if refused:
            cells.append(f"refused for its limit {refused}")
        cells.append(f"minutes {sum(r['minutes'] for r in mine):.1f}")
        for key in ("replies", "tokens_in", "tokens_out", "tokens_cached"):
            told = [r[key] for r in mine if r[key] is not None]
            cells.append(f"{key} {sum(told) if told else 'not told'} ({len(told)} told)")
        print(", ".join(cells))


def check_tasks(out: Path) -> None:
    for task in (t for t in tasks().values() if t.kind == "change" and t.fixed):
        repo = out / f"check-{task.id}" / "repo"
        prepare(task, repo)
        before, _ = hidden_check(task, repo)
        for path in git(source(task.repo), "diff", "--name-only", task.parent, task.fixed).split():
            text = git(source(task.repo), "show", f"{task.fixed}:{path}")
            (repo / path).write_text(text, encoding="utf-8", newline="\n")
        after, said = hidden_check(task, repo)
        verdict = "good" if after and not before else "BAD"
        print(f"{task.id}: before {before}, after {after}: {verdict}")
        if verdict == "BAD":
            print(said[-3000:])


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("action", choices=["check", "run", "batch", "table", "reread"])
    parser.add_argument("--out", type=Path, required=True, help="where the clones and the results go")
    parser.add_argument("--clones", type=Path, help="clone there, not under --out: an agent is told its path")
    parser.add_argument(
        "--at", type=Path, help="clone into this folder for one `run`, emptied first: one already trusted"
    )
    parser.add_argument("--agent", action="append", choices=list(AGENTS))
    parser.add_argument("--task", action="append")
    parser.add_argument("--model", help="another model for one `run`")
    parser.add_argument("--rep", type=int, default=1)
    parser.add_argument("--reps", type=int, default=2)
    args = parser.parse_args()
    out: Path = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    clones: Path | None = args.clones.resolve() if args.clones else None
    if args.action in ("run", "batch") and HOME.name in str(args.at or clones or out):
        print("note: the clones' path holds your user name, and each agent sends it on; see --clones", flush=True)
    known = tasks()
    chosen = [known[name] for name in args.task or known]
    if args.action == "check":
        check_tasks(out)
    elif args.action == "table":
        table(out)
    elif args.action == "reread":
        reread(out)
    elif args.action == "batch":
        batch(args.agent or list(AGENTS), chosen, args.reps, out, clones)
    else:
        for name in args.agent or []:
            for task in chosen:
                print(line(one_run(name, task, args.rep, out, args.model, clones, args.at)), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
