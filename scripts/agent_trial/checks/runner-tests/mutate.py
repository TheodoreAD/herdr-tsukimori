"""The hidden check of the task runner-tests: the agent's tests pass on the runner as it is, and fail on broken ones."""

import subprocess
import sys
from pathlib import Path

RUNNER = Path("scripts/agent_trial/run.py")
TESTS = "tests/unit/test_agent_trial.py"
NEEDED = 7

# Each is one way the runner could be wrong, as (what it says, what it says when broken).
MUTANTS = [
    ("return sum(numbers) if numbers else None", "return sum(numbers)"),
    ('last_has_no_call = not event.get("model_call_id")', "last_has_no_call = True"),
    ('total(used.get("input_tokens"), used.get("cache_read_tokens"))', 'total(used.get("input_tokens"))'),
    ('kind == "item.completed" and item.get("type") == "agent_message"', 'kind == "item.completed"'),
    ("nano / 1e9", "nano / 1e6"),
    ("stopped.add(name)", "pass"),
    ('mine = [r for r in mine if not r["limit_hit"]]', "mine = list(mine)"),
    ("found[-1].strip().lower()", "found[0].strip().lower()"),
    ('("CLAUDE", "HC_", "HERDR", "VIRTUAL_ENV", "PYTHONPATH")', '("CLAUDE",)'),
    ('result.get("status") != "SUCCESS" or result.get("denied_actions")', 'result.get("status") != "SUCCESS"'),
    ('int(said.get("timeout", AGENT_TIMEOUT_S))', "AGENT_TIMEOUT_S"),
]


def passes() -> bool:
    command = [sys.executable, "-B", "-m", "pytest", "-q", "-x", "-p", "no:cacheprovider", TESTS]
    try:
        return subprocess.run(command, capture_output=True, timeout=120, check=False).returncode == 0
    except subprocess.TimeoutExpired:
        return False


def main() -> int:
    original = RUNNER.read_bytes()
    text = original.decode("utf-8").replace("\r\n", "\n")
    if not passes():
        print("the tests do not pass on the runner as it is")
        return 1
    caught = 0
    try:
        for said, broken in MUTANTS:
            if said not in text:
                raise SystemExit(f"the runner no longer says: {said}")
            RUNNER.write_text(text.replace(said, broken, 1), encoding="utf-8", newline="\n")
            found = not passes()
            caught += found
            print(f"{'caught' if found else 'MISSED'}: {said}")
    finally:
        RUNNER.write_bytes(original)
    print(f"caught {caught} of {len(MUTANTS)}")
    return 0 if caught >= NEEDED else 1


if __name__ == "__main__":
    sys.exit(main())
