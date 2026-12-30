import subprocess
import sys
from pathlib import Path

SOURCE = "config/herdr-app/mods/herdr-sessions/flows/restore.js"
TEST = "tests/herdr_mods/herdr-sessions/restore-gap.test.js"


def out(*command: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(command, capture_output=True, text=True, check=False)


assert "export const LAUNCH_GAP_MS = 3000;" in Path(SOURCE).read_text(encoding="utf-8").replace("3_000", "3000"), (
    "value"
)
numstat = out("git", "diff", "--numstat", "--", SOURCE).stdout.split()
assert numstat[:2] == ["1", "1"], f"not a one-line edit: {numstat}"
assert "3000" in Path(TEST).read_text(encoding="utf-8").replace("3_000", "3000"), "the test does not hold the value"
run = out("node", "--test", TEST, "tests/herdr_mods/herdr-sessions/flows.test.js")
print(run.stdout[-3000:], run.stderr[-2000:])
sys.exit(run.returncode)
