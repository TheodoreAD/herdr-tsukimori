"""The made-up computer of the site's pictures: that it leads nowhere near the person's own."""

import json
from pathlib import Path
from typing import TypedDict, cast

import pytest

from tasks import showcase
from tasks.demo import images, window, world


class _Message(TypedDict):
    content: list[dict[str, object]] | str


class _Row(TypedDict):
    type: str
    timestamp: str
    message: _Message


@pytest.mark.parametrize(
    "name", ["HC_TERMINAL_ID", "HERDR_APP_HOME", "CLAUDE_CONFIG_DIR", "ANTHROPIC_API_KEY", "GH_TOKEN", "XDG_STATE_HOME"]
)
def test_nothing_of_the_persons_own_accounts_reaches_the_demo(monkeypatch: pytest.MonkeyPatch, name: str) -> None:
    monkeypatch.setenv(name, "the person's own")
    assert "the person's own" not in window.environment().values()


def test_every_home_folder_the_demo_is_told_of_is_its_own() -> None:
    env = window.environment()
    folders = ("USERPROFILE", "HOME", "LOCALAPPDATA", "APPDATA", "HERDR_APP_HOME", "GH_CONFIG_DIR", "GIT_CONFIG_GLOBAL")
    for name in folders:
        assert Path(env[name]).is_relative_to(window.HOME), name
    assert env["HC_SESSION"] != "default"


def test_a_transcript_has_the_turns_in_order_and_each_result_with_its_call(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(world, "HOME", tmp_path)
    one = world.Claude("a", tmp_path / "p", world.OPUS, 10)
    one.ask("Do it").call("Read", "text", file_path="a.py").say("Done").save()
    rows = [cast(_Row, json.loads(line)) for line in one.path.read_text(encoding="utf-8").splitlines()]
    assert [row["type"] for row in rows] == ["user", "assistant", "user", "assistant"]
    call, result = rows[1]["message"]["content"][0], rows[2]["message"]["content"][0]
    assert isinstance(call, dict)
    assert isinstance(result, dict)
    assert call["id"] == result["tool_use_id"]
    assert [row["timestamp"] for row in rows] == sorted(row["timestamp"] for row in rows)


def test_a_moving_picture_leaves_out_the_frames_in_which_nothing_moved(tmp_path: Path) -> None:
    from PIL import Image  # noqa: PLC0415 - only this test needs it

    frames: list[tuple[Path, float]] = []
    for i, colour in enumerate(["red", "red", "blue"]):
        path = tmp_path / f"{i}.png"
        Image.new("RGB", (40, 40), colour).save(path)
        frames.append((path, i * 0.1))
    images.animate(frames, tmp_path / "out.webp", box=(0, 0, 40, 40))
    with Image.open(tmp_path / "out.webp") as made:
        assert getattr(made, "n_frames", 1) == 2
        assert made.size == (30, 30)


def test_every_picture_a_page_shows_is_one_that_the_demo_makes() -> None:
    website = Path(__file__).parent.parent.parent / "website"
    shown = {
        word.split(")")[0]
        for page in website.glob("*.md")
        for word in page.read_text(encoding="utf-8").split("(assets/pictures/")[1:]
    }
    made = {f"{name}.webp" for name in showcase.names()}
    assert shown
    assert shown <= made
