"""The trial runner (scripts/agent_trial/run.py): what its readers make of the lines each program prints,
and how it reads a task, checks an answer, shares out a batch and sums up the results.

Every line here is made up. No test starts an agent, and the home folder the readers look in is an empty
one of the test's own.
"""

import json
import os
import subprocess
import threading
from pathlib import Path

import pytest

from scripts.agent_trial import run as trial


@pytest.fixture(autouse=True)
def home(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    fake = tmp_path / "home"
    fake.mkdir()
    monkeypatch.setattr(trial, "HOME", fake)
    return fake


def _lines(*events: object) -> str:
    return "".join(json.dumps(event) + "\n" for event in events)


# --- the readers ----------------------------------------------------------------------------------------------------


@pytest.mark.parametrize("name", ["claude_told", "codex_told", "cursor_told", "agy_told", "copilot_told"])
def test_a_reader_of_no_lines_tells_nothing(name: str, tmp_path: Path):
    assert getattr(trial, name)("", tmp_path) == trial.Told()


def test_claude_tells_its_model_session_replies_answer_and_tokens(tmp_path: Path):
    usage = {"input_tokens": 1, "cache_creation_input_tokens": 20, "cache_read_input_tokens": 300, "output_tokens": 4}
    out = _lines(
        {"type": "system", "subtype": "init", "model": "made-up-model", "session_id": "s1"},
        {"type": "system", "subtype": "other", "model": "not-this", "session_id": "not-this"},
        {"type": "assistant", "message": {"id": "m1"}},
        {"type": "assistant", "message": {"id": "m1"}},  # one reply told in two lines
        {"type": "assistant", "message": {"id": "m2"}},
        {
            "type": "result",
            "result": "done",
            "usage": usage,
            "modelUsage": {"made-up-model": 1},
            "total_cost_usd": 0.5,
            "is_error": False,
        },
    )

    assert trial.claude_told(out, tmp_path) == trial.Told(
        answer="done",
        session="s1",
        model="made-up-model",
        replies=2,
        tokens_in=321,
        tokens_out=4,
        tokens_cached=300,
        raw_usage={"usage": usage, "modelUsage": {"made-up-model": 1}, "cost": 0.5},
    )


def test_claude_takes_the_answer_of_a_failed_result_as_its_error(tmp_path: Path):
    told = trial.claude_told(_lines({"type": "result", "result": "usage limit reached", "is_error": True}), tmp_path)

    assert (told.answer, told.error) == ("usage limit reached", "usage limit reached")
    assert (told.tokens_in, told.tokens_out, told.tokens_cached, told.replies) == (None, None, None, None)


def test_codex_tells_its_session_last_message_and_tokens(tmp_path: Path):
    usage = {"input_tokens": 100, "cached_input_tokens": 60, "output_tokens": 7}
    out = _lines(
        {"type": "thread.started", "thread_id": "t1"},
        {"type": "item.completed", "item": {"type": "agent_message", "text": "first"}},
        {"type": "item.completed", "item": {"type": "agent_message", "text": "last"}},
        {"type": "item.completed", "item": {"type": "reasoning", "text": "not this"}},
        {"type": "item.started", "item": {"type": "agent_message", "text": "not this either"}},
        {"type": "turn.completed", "usage": usage},
    )

    assert trial.codex_told(out, tmp_path) == trial.Told(
        answer="last", session="t1", tokens_in=100, tokens_out=7, tokens_cached=60, raw_usage=usage
    )


@pytest.mark.parametrize("kind", ["error", "turn.failed"])
def test_codex_keeps_the_start_of_an_error_event(kind: str, tmp_path: Path):
    event = {"type": kind, "message": "x" * 600}

    assert trial.codex_told(_lines(event), tmp_path).error == json.dumps(event)[:500]


def test_codex_counts_its_replies_and_reads_its_model_from_the_session_file(home: Path, tmp_path: Path):
    def count(total: int) -> dict[str, object]:
        return {"payload": {"type": "token_count", "info": {"total_token_usage": {"total_tokens": total}}}}

    folder = home / ".codex" / "sessions" / "2000" / "01"
    folder.mkdir(parents=True)
    _ = (folder / "rollout-t1.jsonl").write_text(
        _lines(
            {"type": "turn_context", "payload": {"model": "made-up-model"}},
            {"payload": {"type": "token_count", "info": None}},
            count(10),
            count(10),  # the same count written again is no new reply
            count(25),
            {"type": "turn_context", "payload": {}},
        ),
        encoding="utf-8",
    )
    _ = (folder / "rollout-other.jsonl").write_text(_lines(count(99)), encoding="utf-8")

    told = trial.codex_told(_lines({"type": "thread.started", "thread_id": "t1"}), tmp_path)

    assert (told.replies, told.model) == (2, "made-up-model")


def test_cursor_tells_its_model_session_answer_and_tokens(tmp_path: Path):
    usage = {"inputTokens": 1, "cacheReadTokens": 20, "cacheWriteTokens": 300, "outputTokens": 4}
    out = _lines(
        {"type": "system", "subtype": "init", "model": "made-up-model", "session_id": "s1"},
        {"type": "assistant", "model_call_id": "c1"},
        {"type": "tool_call", "model_call_id": "c1"},
        {"type": "tool_call", "model_call_id": "c2"},
        {"type": "assistant"},
        {"type": "result", "result": "done", "usage": usage},
    )

    assert trial.cursor_told(out, tmp_path) == trial.Told(
        answer="done",
        session="s1",
        model="made-up-model",
        replies=3,  # the two calls, and the last reply that made none
        tokens_in=321,
        tokens_out=4,
        tokens_cached=20,
        raw_usage=usage,
    )


def test_cursor_adds_no_reply_when_its_last_one_has_a_call(tmp_path: Path):
    out = _lines({"type": "assistant"}, {"type": "assistant", "model_call_id": "c1"})

    assert trial.cursor_told(out, tmp_path).replies == 1


def test_cursor_takes_the_answer_of_a_failed_result_as_its_error(tmp_path: Path):
    told = trial.cursor_told(_lines({"type": "result", "result": "no", "is_error": True}), tmp_path)

    assert (told.error, told.raw_usage, told.tokens_in) == ("no", None, None)


def test_agy_counts_its_finished_replies_and_adds_the_cache_to_its_input(tmp_path: Path):
    def step(kind: str, state: str, tokens: int) -> dict[str, object]:
        said = {"conversation_id": "c1", "step_type": kind, "state": state, "usage": {"output_tokens": tokens}}
        return {"step_update": said}

    used = {"input_tokens": 5, "cache_read_tokens": 40, "output_tokens": 6}
    out = _lines(
        step("agent_response", "ACTIVE", 1),
        step("agent_response", "DONE", 2),
        step("tool", "DONE", 3),
        step("agent_response", "DONE", 4),
        {"result": {"status": "SUCCESS", "response": "done", "usage": used}},
    )

    assert trial.agy_told(out, tmp_path) == trial.Told(
        answer="done",
        session="c1",
        replies=2,
        tokens_in=45,
        tokens_out=6,
        tokens_cached=40,
        raw_usage={"result": used, "steps": [{"output_tokens": 2}, {"output_tokens": 4}], "denied": None},
    )


@pytest.mark.parametrize("result", [{"status": "FAILED"}, {"status": "SUCCESS", "denied_actions": ["x" * 600]}])
def test_agy_calls_a_failure_or_a_denied_action_an_error(result: dict[str, object], tmp_path: Path):
    told = trial.agy_told(_lines({"result": {**result, "conversation_id": "c2"}}), tmp_path)

    assert told.session == "c2"
    assert told.error == json.dumps({**result, "conversation_id": "c2"})[:500]


def test_copilot_tells_its_last_message_and_session(tmp_path: Path):
    out = _lines(
        {"type": "assistant.message", "data": {"content": "first"}},
        {"type": "assistant.message", "data": {"content": "last"}},
        {"type": "assistant.message", "data": {"content": ""}},  # a reply that only calls a tool
        {"type": "result", "sessionId": "s1"},
    )

    assert trial.copilot_told(out, tmp_path) == trial.Told(answer="last", session="s1")


def test_copilot_sums_the_usage_file_over_its_models(tmp_path: Path):
    def model(count: int, read: int, written: int, cached: int) -> dict[str, object]:
        usage = {"inputTokens": read, "outputTokens": written, "cacheReadTokens": cached}
        return {"requests": {"count": count}, "usage": usage}

    said = {
        "currentModel": "made-up-model",
        "modelMetrics": {"a": model(2, 100, 10, 50), "b": model(3, 200, 20, 60)},
        "totalNanoAiu": 2_500_000_000,
    }
    _ = (tmp_path / "usage.json").write_text(json.dumps(said), encoding="utf-8")

    assert trial.copilot_told("", tmp_path) == trial.Told(
        model="made-up-model",
        replies=5,
        tokens_in=300,  # the cached ones are not added again
        tokens_out=30,
        tokens_cached=110,
        raw_usage={"ai_credits": 2.5, "told": said},
    )


def test_copilot_records_no_credits_that_the_usage_file_does_not_tell(tmp_path: Path):
    _ = (tmp_path / "usage.json").write_text("{}", encoding="utf-8")

    told = trial.copilot_told("", tmp_path)

    assert told == trial.Told(raw_usage={"ai_credits": None, "told": {}})


# --- tasks, events, numbers and answers -----------------------------------------------------------------------------


def test_a_task_takes_every_field_from_what_the_file_says():
    said = {
        "kind": "change",
        "repo": "r",
        "parent": "p",
        "brief": "b",
        "answer": 42,
        "fixed": "f",
        "setup": ["s", 1],
        "tests": ["t"],
        "check": ["c"],
        "checks": "folder",
        "timeout": "30",
        "items": ["a"],
        "gives": "given",
    }

    assert trial.task_of("n", said) == trial.Task(
        id="n",
        kind="change",
        repo="r",
        parent="p",
        brief="b",
        answer="42",
        fixed="f",
        setup=["s", "1"],
        tests=["t"],
        check=["c"],
        checks="folder",
        timeout=30,
        items=["a"],
        gives="given",
    )


def test_a_task_has_empty_fields_and_the_usual_time_limit_where_the_file_says_nothing():
    task = trial.task_of("n", {"setup": "not a list"})

    assert task == trial.Task(id="n", kind="", repo="", parent="", brief="")
    assert task.timeout == trial.AGENT_TIMEOUT_S == 600


def test_events_are_the_lines_that_hold_a_json_object():
    text = 'starting\n{"a": 1}\n[1, 2]\n {"indented": 1}\n{broken\n\n{"b": 2}\n'

    assert trial.events(text) == [{"a": 1}, {"b": 2}]


@pytest.mark.parametrize(
    ("values", "expected"),
    [((), None), ((None, "3", 1.5), None), ((0,), 0), ((1, None, 2, "4"), 3)],
)
def test_a_total_adds_the_whole_numbers_and_is_unknown_without_any(values: tuple[object, ...], expected: int | None):
    assert trial.total(*values) == expected


@pytest.mark.parametrize(
    ("said", "expected", "right"),
    [
        ("ANSWER: 42", "42", True),
        ("I think.\nANSWER: `**Lease**`", "lease", True),
        ("ANSWER: 12,000 tokens", "12000", True),
        ("ANSWER: 5 minutes.", "5", True),
        ("ANSWER: run_one", "runone", True),
        ("ANSWER: 1\nANSWER: 2", "2", True),  # the last one counts
        ("ANSWER: 1\nANSWER: 2", "1", False),
        ("ANSWER: 43", "42", False),
        ("42", "42", False),
        ("answer: 42", "42", False),
        ("", "", False),
    ],
)
def test_an_answer_is_the_last_answer_line_without_its_dressing(said: str, expected: str, right: bool):
    task = trial.Task(id="n", kind="lookup", repo="r", parent="p", brief="b", answer=expected)

    assert trial.answered(task, said) is right


# --- the environment ------------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("items", "said", "right"),
    [
        (["a.js", "b.js"], "ANSWER: b.js, a.js", True),
        (["a.js", "b.js"], "ANSWER: `src/a.js` and **b.js**.", True),
        (["a.js", "b.js"], "ANSWER: a.js", False),
        (["a.js"], "ANSWER: a.js, b.js", False),
        (["tsc", "src/x.js:4"], "ANSWER: [TSC], src\\x.js:4", True),  # the brief spoke of square brackets
        (["tsc", "src/x.js:4"], "ANSWER: tsc, x.js:4", False),
        (["a.js"], "a.js", False),
    ],
)
def test_an_answer_of_several_things_holds_exactly_those(items: list[str], said: str, right: bool):
    task = trial.Task(id="n", kind="lookup", repo="r", parent="p", brief="b", items=items)

    assert trial.answered(task, said) is right


def test_a_clean_environment_drops_the_virtual_environment_and_this_session(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    venv, other = tmp_path / ".venv", tmp_path / "bin"
    env = {
        "VIRTUAL_ENV": str(venv),
        "VIRTUAL_ENV_PROMPT": "x",
        "PATH": os.pathsep.join([str(venv / "Scripts"), str(other), str(venv)]),
        "PYTHONPATH": "x",
        "CLAUDECODE": "1",
        "CLAUDE_CODE_ENTRYPOINT": "cli",
        "HC_PANE": "1",
        "HERDR_SOCKET": "x",
        "KEPT": "yes",
    }
    monkeypatch.setattr(os, "environ", dict(env))

    assert trial.clean_env() == {"PATH": str(other), "KEPT": "yes"}
    assert os.environ == env  # this process keeps its own


def test_a_clean_environment_leaves_the_path_alone_without_a_virtual_environment(monkeypatch: pytest.MonkeyPatch):
    path = os.pathsep.join(["one", "two"])
    monkeypatch.setattr(os, "environ", {"PATH": path})

    assert trial.clean_env() == {"PATH": path}


# --- a batch --------------------------------------------------------------------------------------------------------


class Runs:
    """Stands in for `one_run`: notes each job and ends it as the test says."""

    def __init__(self) -> None:
        self.started: list[tuple[str, str, int]] = []
        self.limited: set[str] = set()
        self.broken: dict[tuple[str, str, int], Exception] = {}

    def __call__(
        self, name: str, task: trial.Task, rep: int, _out: Path, _model: str | None, _clones: Path | None
    ) -> dict[str, object]:
        job = (name, task.id, rep)
        self.started.append(job)
        if job in self.broken:
            raise self.broken[job]
        return {"agent": name, "task": task.id, "rep": rep, "limit_hit": name in self.limited}


@pytest.fixture
def runs(monkeypatch: pytest.MonkeyPatch) -> Runs:
    fake = Runs()
    monkeypatch.setattr(trial, "one_run", fake)
    return fake


def _tasks(*names: str) -> list[trial.Task]:
    return [trial.task_of(name, {}) for name in names]


def test_a_batch_runs_every_agent_on_every_task_in_each_rep(runs: Runs, tmp_path: Path):
    trial.batch(["codex", "agy"], _tasks("t", "u"), 2, tmp_path)

    expected = [(name, task, rep) for name in ("codex", "agy") for task in ("t", "u") for rep in (1, 2)]
    assert sorted(runs.started) == sorted(expected)
    for name in ("codex", "agy"):
        assert [job[1:] for job in runs.started if job[0] == name] == [("t", 1), ("u", 1), ("t", 2), ("u", 2)]


def test_a_batch_leaves_out_a_run_that_has_its_result(runs: Runs, tmp_path: Path):
    (tmp_path / "codex-t-1").mkdir()
    _ = (tmp_path / "codex-t-1" / "result.json").write_text("{}", encoding="utf-8")
    (tmp_path / "codex-t-2").mkdir()  # begun, never finished

    trial.batch(["codex"], _tasks("t"), 2, tmp_path)

    assert runs.started == [("codex", "t", 2)]


def test_an_agent_whose_limit_is_used_up_gets_no_more_tasks(runs: Runs, tmp_path: Path, capsys):
    runs.limited.add("codex")

    trial.batch(["codex", "agy"], _tasks("t", "u", "v"), 2, tmp_path)

    assert [job for job in runs.started if job[0] == "codex"] == [("codex", "t", 1)]
    assert len([job for job in runs.started if job[0] == "agy"]) == 6
    said = capsys.readouterr().out
    assert said.count("codex: its limit is used up, no more tasks for it") == 1
    assert "agy: its limit" not in said


@pytest.mark.parametrize("error", [RuntimeError, OSError, ValueError, subprocess.SubprocessError])
def test_a_run_that_breaks_is_reported_and_the_agent_goes_on(
    error: type[Exception], runs: Runs, tmp_path: Path, capsys
):
    runs.broken[("codex", "t", 1)] = error("boom")

    trial.batch(["codex"], _tasks("t", "u"), 1, tmp_path)

    assert runs.started == [("codex", "t", 1), ("codex", "u", 1)]
    assert "codex: the run broke, not the agent: boom" in capsys.readouterr().out


def test_a_batch_has_two_runs_going_and_never_two_of_one_agent(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    both = threading.Barrier(2, timeout=10)  # passes only when a second run is going at the same time
    lock = threading.Lock()
    going: list[str] = []
    seen: list[list[str]] = []
    met: list[str] = []

    def one_run(name: str, *_rest: object) -> dict[str, object]:
        with lock:
            going.append(name)
            seen.append(list(going))
        _ = both.wait()
        with lock:
            going.remove(name)
            met.append(name)
        return {"limit_hit": False}

    monkeypatch.setattr(trial, "one_run", one_run)

    trial.batch(["codex", "agy"], _tasks("t", "u"), 1, tmp_path)

    assert sorted(met) == ["agy", "agy", "codex", "codex"]
    assert all(len(names) == len(set(names)) <= 2 for names in seen)


def test_a_batch_hands_each_run_its_folders_and_no_other_model(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    handed: list[tuple[object, ...]] = []

    def one_run(*args: object) -> dict[str, object]:
        handed.append(args)
        return {"limit_hit": False}

    monkeypatch.setattr(trial, "one_run", one_run)
    task = _tasks("t")[0]

    trial.batch(["codex"], [task], 1, tmp_path / "out", tmp_path / "clones")

    assert handed == [("codex", task, 1, tmp_path / "out", None, tmp_path / "clones")]


# --- the table ------------------------------------------------------------------------------------------------------


def _result(out: Path, folder: str, agent: str, **said: object) -> None:
    result = {
        "agent": agent,
        "passed": False,
        "limit_hit": False,
        "minutes": 1.0,
        "replies": None,
        "tokens_in": None,
        "tokens_out": None,
        "tokens_cached": None,
    }
    (out / folder).mkdir()
    _ = (out / folder / "result.json").write_text(json.dumps(result | said), encoding="utf-8")


def test_the_table_sums_each_agent_and_leaves_its_refusals_out(tmp_path: Path, capsys):
    _result(tmp_path, "a", "agy", passed=True, minutes=1.25, replies=2, tokens_in=10, tokens_out=0)
    _result(tmp_path, "b", "agy", minutes=2.0, replies=3)
    _result(tmp_path, "c", "agy", limit_hit=True, minutes=50.0, replies=100, tokens_in=100)
    _result(tmp_path, "d", "codex", passed=True)

    trial.table(tmp_path)

    assert capsys.readouterr().out.splitlines() == [  # the agents in the order the runner lists them
        "codex: passed 1/1, minutes 1.0, replies not told (0 told), tokens_in not told (0 told), "
        "tokens_out not told (0 told), tokens_cached not told (0 told)",
        "agy: passed 1/2, refused for its limit 1, minutes 3.2, replies 5 (2 told), tokens_in 10 (1 told), "
        "tokens_out 0 (1 told), tokens_cached not told (0 told)",
    ]


def test_the_table_of_no_results_is_empty(tmp_path: Path, capsys):
    trial.table(tmp_path)

    assert capsys.readouterr().out == ""
