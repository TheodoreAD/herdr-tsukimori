"""The plans panel as it behaves on screen: the mod's own code run under node with stand-ins for Herdr
(tests/herdr_panel/, driven by tasks/herdr_preview.py), over a made-up listing of plan-conveyor's.
Skipped where node is absent.
"""

# pyright: reportAny=false, reportExplicitAny=false
# pyrefly: ignore-errors[explicit-any]
# Structural: the listing is JSON shaped like plans.py's.

import json
import shutil
from typing import Any

import pytest

from tasks import herdr_preview

pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="needs node")

_SHOW: herdr_preview.Step = {"outline": True}


@pytest.fixture
def panel(tmp_path):
    """Run steps on the plans panel, in a home folder with plan-conveyor and two plans, or without."""
    home = tmp_path / "home"
    env = {"HOME": str(home), "USERPROFILE": str(home)}
    folder = tmp_path / "app" / "plans"
    folder.mkdir(parents=True)
    retry = folder / "2026-12-01-add-retry.md"
    _ = retry.write_text("# Add a retry\n\n- [NEEDS CLARIFICATION: how many times?]\n", encoding="utf-8")
    cache = folder / "2026-12-02-cache.md"
    _ = cache.write_text("# A cache\n", encoding="utf-8")
    odd = folder / "2026-12-03-odd.md"
    _ = odd.write_text("# Odd\n", encoding="utf-8")
    listing: list[dict[str, Any]] = [
        {"path": cache.as_posix(), "status": "idea", "title": "A cache", "updated": "2026-12-02", "where": "store"},
        {"path": retry.as_posix(), "status": "in-progress", "title": "Add a retry", "updated": "2026-12-20"},
        {"path": odd.as_posix(), "status": "stage 1 built, stage 2 next", "title": "Odd", "updated": "2026-12-03"},
    ]
    runs: list[int] = []

    def run(*steps: herdr_preview.Step, installed: bool = True, **options: Any) -> herdr_preview.Screen:
        runs.append(1)
        script = home / ".agents" / "skills" / "plan-conveyor" / "scripts" / "plans.py"
        if installed:
            script.parent.mkdir(parents=True, exist_ok=True)
            _ = script.write_text("", encoding="utf-8")
        transcript = home / ".claude" / "projects" / "w" / "s1.jsonl"  # where the harness finds the home folder
        screen = herdr_preview.render(
            tmp_path / f"run{len(runs)}",
            transcript,
            list(steps),
            mod="plans-panel",
            plans=json.dumps(listing),
            env=env,
            **options,
        )
        assert screen["unknown"] == [], "Herdr has no such builder method"
        assert screen["missing"] == []
        return screen

    return run


def test_what_is_moving_comes_before_the_ideas_with_the_counts_above(panel):
    (shown,) = panel(_SHOW)["outlines"]

    assert "1 in progress · 1 idea · 1 other" in shown  # and not the odd status in its own words
    assert shown.index("Add a retry") < shown.index("A cache")
    assert "1 open question" in shown
    assert "how many times?" not in shown


def test_a_plan_opens_to_its_questions_and_closes_again(panel):
    screen = panel({"click": "plan-2026-12-01"}, _SHOW, {"click": "plan-2026-12-01"}, _SHOW)
    opened, closed = screen["outlines"]

    assert "how many times?" in opened
    assert "how many times?" not in closed
    assert "plan-2026-12-02-cache.md" not in screen["ids"]  # nothing to open
    assert "start-2026-12-02-cache.md" in screen["ids"]


def test_without_the_skill_the_panel_says_what_is_missing(panel):
    (shown,) = panel(_SHOW, installed=False)["outlines"]

    assert "plan-conveyor is not installed" in shown


def test_a_space_on_another_machine_is_not_read(panel):
    (shown,) = panel(_SHOW, machine="box")["outlines"]

    assert "another machine" in shown
