"""The cutting of the site's pictures. It needs Pillow, which this repository does not install."""

# pyright: reportAny=false

import importlib
import json
from pathlib import Path

import pytest


def test_a_picture_is_cut_and_a_moving_one_leaves_out_the_frames_in_which_nothing_moved(tmp_path: Path) -> None:
    """Skipped where Pillow is absent, as it is by default: run it with `uv run --with pillow pytest`."""
    image = pytest.importorskip("PIL.Image")
    images = importlib.import_module("tasks.demo.images")
    frames: list[tuple[str, float]] = []
    for i, colour in enumerate(["red", "red", "blue"]):
        path = tmp_path / f"{i}.png"
        image.new("RGB", (40, 40), colour).save(path)
        frames.append((str(path), i * 0.1))
    plan = tmp_path / "jobs.json"
    jobs = [
        {"target": str(tmp_path / "cut.webp"), "box": [0, 0, 10, 20], "source": frames[0][0]},
        {"target": str(tmp_path / "moving.webp"), "box": None, "frames": frames},
    ]
    plan.write_text(json.dumps(jobs), encoding="utf-8")
    images.main(plan)
    with image.open(tmp_path / "cut.webp") as made:
        assert made.size == (10, 20)
    with image.open(tmp_path / "moving.webp") as made:
        assert made.n_frames == 2
        assert made.size == (30, 30)
