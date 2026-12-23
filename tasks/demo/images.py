"""The demo's screenshots made into the site's pictures: cut, and saved as WebP."""

import time
from collections.abc import Callable, Sequence
from pathlib import Path

from PIL import Image

Box = tuple[int, int, int, int]


def save(source: Path, target: Path, box: Box | None = None) -> None:
    """Without loss: a window is flat colours and small letters, where that is small too, and stays sharp."""
    target.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(source) as picture:
        cut = picture.convert("RGB")
        if box is not None:
            cut = cut.crop(box)
        cut.save(target, "WEBP", lossless=True, quality=100, method=6)


def record(shot: Callable[[Path], None], folder: Path, seconds: float) -> list[tuple[Path, float]]:
    """Pictures one after the other for so long, each with the time it was taken at."""
    folder.mkdir(parents=True, exist_ok=True)
    began = time.monotonic()
    taken: list[tuple[Path, float]] = []
    while (now := time.monotonic() - began) < seconds:
        path = folder / f"{len(taken):03}.png"
        shot(path)
        taken.append((path, now))
    return taken


def animate(frames: Sequence[tuple[Path, float]], target: Path, box: Box, scale: float = 0.75) -> None:
    """One moving picture, with the frames in which nothing changed left out."""
    kept: list[Image.Image] = []
    times: list[float] = []
    for path, at in frames:
        with Image.open(path) as picture:
            cut = picture.convert("RGB").crop(box)
        small = cut.resize(  # pyright: ignore[reportUnknownMemberType] - Pillow types its numpy sizes only where numpy is
            (round(cut.width * scale), round(cut.height * scale)), Image.Resampling.LANCZOS
        )
        if kept and kept[-1].tobytes() == small.tobytes():
            continue
        kept.append(small)
        times.append(at)
    ends = [*times[1:], frames[-1][1] + 0.15]
    durations = [max(20, round((end - begin) * 1000)) for begin, end in zip(times, ends, strict=True)]
    kept[0].save(
        target, "WEBP", save_all=True, append_images=kept[1:], duration=durations, loop=0, quality=72, method=4
    )
