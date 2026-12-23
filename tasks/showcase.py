"""A demo of the mods over invented projects, and the pictures of the site, taken from it.

The demo is a second Herdr with a home folder and a core of its own (`tasks/demo/window.py`), filled with made-up
projects, agents and transcripts (`tasks/demo/world.py`). So no picture shows anybody's work, each can be taken again
after a change, and somebody who changes a mod sees it as a new user would. Windows only: the clicks are Windows
messages.
"""

import json
import sys
import time
from collections.abc import Callable
from pathlib import Path

from invoke import Context, task
from invoke.exceptions import Exit

from .demo import window, world

Json = dict[str, object]

PICTURES = Path(__file__).parent.parent / "website" / "assets" / "pictures"
_RAW = window.ROOT / "pictures"
# The left, top, right and bottom of a part of the window, in the pixels of a 1920 by 1230 picture.
_SIDEBAR = (0, 0, 403, 560)
_PANEL = (1356, 62, 1920, 960)
_STATUS = (403, 1188, 1920, 1230)
_SCENE = (12, 75, 1344, 1176)


def _needs_windows() -> None:
    if sys.platform != "win32":
        raise Exit("[showcase] the demo runs on Windows only")


def _panel() -> None:
    """The Session panel, for the tab in front: Herdr remembers what is open on the right for each tab."""
    window.do("layout.show", {"id": "panel"})
    time.sleep(1.5)  # opened for the first time, it chooses its own tab after a moment, and would undo the next line
    window.do("layout.select", {"stack": "panel-body", "child": "session"})


def _session_panel() -> None:
    window.do("space.select", {"index": 1})
    window.do("tab.select", {"index": 1})
    _panel()


def _theme(name: str, *, light: bool = False) -> Callable[[], None]:
    def change() -> None:
        world.set_appearance("light" if light else "dark")
        window.do("app.theme", {"name": name})

    return change


def _click(x: int, y: int) -> Callable[[], None]:
    return lambda: window.click(x, y)


def _do(command: str) -> Callable[[], None]:
    return lambda: window.do(command)


def _space(index: int, tab: int) -> Callable[[], None]:
    def show() -> None:
        window.do("space.select", {"index": index})
        window.do("tab.select", {"index": tab})
        time.sleep(1)  # the panel opened next belongs to the tab in front, and it is not there at once

    return show


# Each picture: its name, what to do first, and how long to let the window settle, in seconds.
_SCENES: list[tuple[str, list[Callable[[], None]], float]] = [
    ("hero", [_theme("graphite"), _session_panel], 4),
    ("subagent", [_click(1564, 461)], 2),
    ("codex", [_space(2, 2), _panel], 4),
    ("waiting", [_session_panel, _click(312, 31)], 2),
    ("question", [_click(326, 169)], 2),
    ("restore", [_click(98, 31), _session_panel, world.save_as_before_the_reboot, _do("herdr-sessions.restore")], 4),
    ("clearing", [window.escape, _do("tsukimori-clearing.clearing")], 3),
    ("festival", [_do("tsukimori-clearing.festival")], 2),
    ("theme-paper", [_do("tsukimori-clearing.toggle"), _session_panel, _theme("paper", light=True)], 3),
    ("theme-mist", [_theme("tsukimori-mist", light=True)], 3),
    ("theme-tsukimori", [_theme("tsukimori")], 3),
    ("theme-ink", [_theme("ink")], 3),
]

# Parts of those pictures that stand alone: the name, the picture it is cut from, and where.
_CUTS = (
    ("sidebar", "question", _SIDEBAR),
    ("timeline", "subagent", _PANEL),
    ("timeline-codex", "codex", _PANEL),
    ("status-bar", "hero", _STATUS),
)
_MOVING = "clearing-moving"


def names() -> list[str]:
    """Every picture `inv showcase.pictures` makes."""
    return [*(name for name, _, _ in _SCENES), *(name for name, _, _ in _CUTS), _MOVING]


def _job(name: str, box: tuple[int, int, int, int] | None, **source: object) -> Json:
    """One picture for `tasks/demo/images.py` to make."""
    return {"target": str(PICTURES / f"{name}.webp"), "box": box, **source}


@task
def start(_c: Context):
    """Open a second Herdr window with invented projects and agents, from an empty home. Yours is not touched."""
    _needs_windows()
    window.fresh()
    spaces = world.build()
    world.install_mods()
    window.reopen()
    world.open_agents(spaces)
    print(f"[showcase] the demo is open; its home is {window.HOME}")


@task
def stop(_c: Context):
    """Close the demo's window and end its core, and nothing else."""
    _needs_windows()
    window.stop()


@task(help={"only": "the pictures to keep, quoted, as in `--only 'hero,clearing'`; every scene still runs"})
def pictures(c: Context, only: str = ""):
    """Take the site's pictures from a fresh demo. Look at each before you commit it."""
    _needs_windows()
    start.body(c)
    time.sleep(12)  # until herdr-sessions has said which model each agent runs on, and who asks
    if found := window.errors():
        raise Exit("[showcase] Herdr reports errors:\n" + "\n".join(found))
    wanted = {name for name in only.split(",") if name}
    jobs: list[Json] = []
    for name, steps, settle in _SCENES:
        for step in steps:
            step()
        window.rest_pointer()
        time.sleep(settle)
        if wanted and name not in wanted:
            continue
        window.shot(_RAW / f"{name}.png")
        jobs.append(_job(name, None, source=str(_RAW / f"{name}.png")))
        jobs += [_job(cut, box, source=str(_RAW / f"{name}.png")) for cut, source, box in _CUTS if source == name]
        if name == "clearing":
            jobs.append(_job(_MOVING, _SCENE, frames=window.record(_RAW / "frames", seconds=4)))
    window.stop()
    plan = _RAW / "jobs.json"
    _ = plan.write_text(json.dumps(jobs), encoding="utf-8")
    c.run(f'uv run --no-project --with pillow python tasks/demo/images.py "{plan}"')
    print(f"[showcase] pictures in {PICTURES}")
