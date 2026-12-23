"""The demo's screenshots made into the site's pictures: cut, and saved as WebP. Run by `inv showcase.pictures` through
`uv run --with pillow`, so the repository needs no imaging dependency.

`python images.py <jobs.json>` takes a list of `{"source": path, "target": path, "box": [l, t, r, b] | null}`. For a
moving picture, `frames`, a list of `[path, seconds]`, stands in place of `source`.
"""

# Pillow exists only in that run, so the checkers can't see it.
# pyright: reportMissingImports=false, reportUnknownMemberType=false, reportUnknownVariableType=false, reportUnknownArgumentType=false, reportUnknownParameterType=false
# pyrefly: ignore-errors[missing-import]

import json
import sys
from collections.abc import Sequence
from pathlib import Path
from typing import NotRequired, TypedDict, cast

from PIL import Image


class Job(TypedDict):
    target: str
    box: list[int] | None
    source: NotRequired[str]
    frames: NotRequired[list[tuple[str, float]]]


_MOVING_SCALE = 0.75


def save(source: Path, target: Path, box: Sequence[int] | None) -> None:
    """Without loss: a window is flat colours and small letters, where that is small too, and stays sharp."""
    with Image.open(source) as picture:
        cut = picture.convert("RGB")
        if box is not None:
            cut = cut.crop(tuple(box))
        cut.save(target, "WEBP", lossless=True, quality=100, method=6)


def animate(frames: Sequence[tuple[str, float]], target: Path, box: Sequence[int] | None) -> None:
    """One moving picture, with the frames in which nothing changed left out."""
    kept = []
    times: list[float] = []
    for path, at in frames:
        with Image.open(path) as picture:
            cut = picture.convert("RGB")
            if box is not None:
                cut = cut.crop(tuple(box))
        size = (round(cut.width * _MOVING_SCALE), round(cut.height * _MOVING_SCALE))
        small = cut.resize(size, Image.Resampling.LANCZOS)
        if kept and kept[-1].tobytes() == small.tobytes():
            continue
        kept.append(small)
        times.append(at)
    ends = [*times[1:], frames[-1][1] + 0.15]
    durations = [max(20, round((end - begin) * 1000)) for begin, end in zip(times, ends, strict=True)]
    kept[0].save(
        target, "WEBP", save_all=True, append_images=kept[1:], duration=durations, loop=0, quality=72, method=4
    )


def main(jobs: Path) -> None:
    for job in cast(list[Job], json.loads(jobs.read_text(encoding="utf-8"))):
        target = Path(job["target"])
        target.parent.mkdir(parents=True, exist_ok=True)
        if "frames" in job:
            animate(job["frames"], target, job["box"])
        else:
            save(Path(job.get("source", "")), target, job["box"])


if __name__ == "__main__":
    main(Path(sys.argv[1]))
