import re
import subprocess
import sys
from pathlib import Path

left = [
    str(path)
    for root in ("config", "tests")
    for path in Path(root).rglob("*.js")
    if "node_modules" not in path.parts and re.search(r"\bsubagentOf\b", path.read_text(encoding="utf-8"))
]
assert not left, f"the old name is still in {left}"
core = Path("config/herdr-app/mods/herdr-sessions/core/subagents.js").read_text(encoding="utf-8")
assert "export function readSubagent(" in core, "not renamed"
run = subprocess.run(
    ["node", "--test", "tests/herdr_mods/herdr-sessions/subagents.test.js"], capture_output=True, text=True, check=False
)
print(run.stdout[-3000:], run.stderr[-2000:])
sys.exit(run.returncode)
