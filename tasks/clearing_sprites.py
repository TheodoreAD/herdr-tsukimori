"""What moves in the moonlit clearing (`config/herdr-app/mods/tsukimori-clearing`), painted pixel by pixel.

Each sprite is a list of frames, and each frame a grid of colours. The stag's legs, the flowers that grow
where he treads and the fireworks are worked out rather than drawn, so that a hoof stands still on the ground
while the body passes over it, and no two patches of flowers are alike. `clearing_font.py` makes letters of
them, for Herdr can only swap an element's text without running a script.
"""

import math
from collections.abc import Callable, Sequence
from itertools import pairwise
from random import Random

type Grid = list[list[str | None]]

GAIT = 8  # frames of one stride
STRIDE = 20  # pixels he covers in it
PATCHES = 10  # kinds of flower patch
_CORD, _SAG = 366, 40  # how long the garland between the trees is, and how far it hangs
# Where its lanterns hang.
GARLAND = [(x, round(_SAG * 4 * (x / _CORD) * (1 - x / _CORD))) for x in range(21, _CORD, 36)]
GROWTH = 6  # steps a patch grows in, from the first shoots to open flowers

_COAT = {"high": "#fffdf2", "body": "#ece7d6", "shade": "#bfc0c6", "deep": "#8b90a6"}
_FAR = {"high": "#a4a9ba", "body": "#9298ad", "shade": "#7a8099", "deep": "#666c86"}  # the legs on the far side
_ANTLER, _ANTLER_LIT, _ANTLER_FAR = "#8fe0cf", "#e2fff5", "#5fa9a4"
_HOOF, _EYE, _NOSE = "#d9b45e", "#1d2233", "#5b5468"
_GRASS = ("#2c6a4a", "#3a8156", "#4d9a62")  # from the foot up, close to the meadow's own
_STEMS = ("#4f9a5b", "#6fbf6a", "#3f8557", "#8fd07a")


def blank(width: int, height: int) -> Grid:
    return [[None] * width for _ in range(height)]


def mirrored(grid: Grid) -> Grid:
    return [row[::-1] for row in grid]


def from_rows(rows: Sequence[str], colours: dict[str, str]) -> Grid:
    return [[colours.get(mark) for mark in row] for row in rows]


def _dot(grid: Grid, x: float, y: float, colour: str) -> None:
    column, row = round(x), round(y)
    if 0 <= row < len(grid) and 0 <= column < len(grid[0]):
        grid[row][column] = colour


def _line(grid: Grid, start: tuple[float, float], end: tuple[float, float], colour: str, width: int = 1) -> None:
    steps = max(1, math.ceil(max(abs(end[0] - start[0]), abs(end[1] - start[1])) * 1.5))
    for i in range(steps + 1):
        x = start[0] + (end[0] - start[0]) * i / steps
        y = start[1] + (end[1] - start[1]) * i / steps
        for w in range(width):
            _dot(grid, x + w - (width - 1) / 2, y, colour)


type Edge = Sequence[tuple[float, float]]


def _along(edge: Edge, x: float) -> float:
    """The height of an outline at `x`, eased between its points."""
    for (ax, ay), (bx, by) in pairwise(edge):
        if ax <= x <= bx:
            t = (x - ax) / (bx - ax)
            return ay + (by - ay) * t * t * (3 - 2 * t)
    return edge[0][1] if x < edge[0][0] else edge[-1][1]


def _between(grid: Grid, top: Edge, bottom: Edge, coat: dict[str, str], down: float = 0.0) -> None:
    """The body between two outlines, lit from above, where the moon is."""
    for x in range(math.ceil(top[0][0]), math.floor(top[-1][0]) + 1):
        high, low = _along(top, x) + down, _along(bottom, x) + down
        for y in range(round(high), round(low) + 1):
            depth = (y - high) / max(1.0, low - high)
            # The light breaks up into the shade over a row or two.
            depth += 0.05 if (x + y) % 2 else -0.05
            key = "high" if depth < 0.17 else "body" if depth < 0.62 else "shade" if depth < 0.9 else "deep"
            _dot(grid, x, y, coat[key])


def _step(phase: float) -> tuple[float, float]:
    """Where a hoof is at `phase` of the stride: how far before the hip, and how high off the ground."""
    down = 0.62  # of the stride, a hoof is on the ground and moves back exactly as fast as he moves on
    reach = STRIDE * down / 2
    if phase < down:
        return reach - STRIDE * phase, 0.0
    lifted = (phase - down) / (1 - down)
    return -reach + 2 * reach * (lifted * lifted * (3 - 2 * lifted)), 4.2 * math.sin(math.pi * lifted)


def _leg(grid: Grid, hip: tuple[float, float], phase: float | None, hind: bool, coat: dict[str, str]) -> None:
    ahead, up = (0.0, 0.0) if phase is None else _step(phase)
    ground = 72.0
    hoof = (hip[0] + ahead, ground - up)
    # The joint is off the straight line from hip to hoof: a hock points back, a knee forward.
    share = 0.52
    bend = (-2.6 - up * 0.45) if hind else (0.7 + up * 0.95)
    joint = (hip[0] + ahead * share + bend, hip[1] + (hoof[1] - hip[1]) * share - up * 0.25)
    _line(grid, hip, joint, coat["body"], 4 if hind else 3)
    _line(grid, (hip[0] - 1, hip[1]), (joint[0] - 1, joint[1]), coat["shade"], 1)
    _line(grid, joint, (hoof[0], hoof[1] - 2), coat["body"], 2)
    _line(grid, (joint[0] - 0.6, joint[1]), (hoof[0] - 0.6, hoof[1] - 2), coat["shade"], 1)
    lit = coat is _COAT
    for x in (-1, 0, 1):
        _dot(grid, hoof[0] + x, hoof[1], _HOOF if lit else "#8d7a55")
    _dot(grid, hoof[0], hoof[1] - 1, _HOOF if lit else "#8d7a55")


# An antler as strokes from its root, in pixels: the beam sweeps back and up, the tines reach forward from it.
_BEAM = ((0, 0), (-3, -5), (-8, -11), (-11, -18), (-10, -25), (-6, -31))
_TINES = (
    ((-1, -3), (5, -6), (8, -11)),
    ((-6, -9), (1, -13), (3, -18)),
    ((-10, -16), (-4, -20), (-2, -25)),
    ((-11, -19), (-16, -23), (-17, -28)),
    ((-10, -25), (-13, -31)),
)


_CROWN = 0.86  # which keeps the highest flower in the picture


def _antler(grid: Grid, root: tuple[float, float], wide: float, colour: str, tip: str) -> None:
    def at(point: tuple[int, int]) -> tuple[float, float]:
        return root[0] + point[0] * wide, root[1] + point[1] * _CROWN

    for i, (a, b) in enumerate(pairwise(_BEAM)):
        _line(grid, at(a), at(b), colour, 2 if i < 3 else 1)
    for stroke in _TINES:
        for a, b in pairwise(stroke):
            _line(grid, at(a), at(b), colour)
    for x, y in (at(_BEAM[-1]), *(at(stroke[-1]) for stroke in _TINES)):
        _dot(grid, x, y, tip)
        _dot(grid, x, y + 1, tip)


_BACK: Edge = ((6, 48), (8, 45), (13, 43), (19, 43), (26, 45), (32, 44), (37, 41), (41, 38))
_BELLY: Edge = ((6, 51), (8, 55), (13, 57), (19, 56.5), (26, 56), (32, 58), (37, 59), (41, 55))


def stag(phase: float | None, glow: bool = False) -> Grid:  # noqa: C901 - one picture, painted from back to front
    """The stag spirit facing right, `phase` of a stride in, or standing. `glow` lights his antlers."""
    grid = blank(74, 74)
    walking = phase is not None
    turn = phase or 0.0
    # His back dips and his head nods twice a stride.
    dip = 0.6 * math.cos(4 * math.pi * turn) if walking else 0.0
    nod = 0.9 * math.cos(4 * math.pi * turn + 0.8) if walking else -1.0
    fore, rear = (36.0, 54 + dip), (14.0, 53 + dip)
    hx, hy = 53.0, 33 + nod

    # The order the hooves land in: a walk is hind, fore, hind, fore, a quarter of a stride apart.
    def beat(offset: float) -> float | None:
        return (turn + offset) % 1 if walking else None

    _leg(grid, (rear[0] + 3, rear[1]), beat(0.5), True, _FAR)
    _leg(grid, (fore[0] + 2, fore[1]), beat(0.75), False, _FAR)
    _antler(grid, (hx, hy - 4), -0.62, _ANTLER_FAR, _ANTLER)

    swing = math.sin(2 * math.pi * turn) if walking else 0.0
    _line(grid, (6, 47 + dip), (3 - swing * 0.6, 50 + dip), _COAT["high"], 2)  # the tail
    _line(grid, (4 - swing * 0.6, 50 + dip), (4 - swing, 53 + dip), _COAT["body"], 2)
    _leg(grid, rear, beat(0.0), True, _COAT)
    _leg(grid, fore, beat(0.25), False, _COAT)
    _between(grid, _BACK, _BELLY, _COAT, dip)
    for i in range(9):  # the haunch over the hind leg, and the shoulder over the front one
        _line(grid, (10.5 + i * 0.75, 55 + dip + i * 0.45), (14.5 + i * 0.4, 55 + dip + i * 0.45), _COAT["body"])

    # The neck, from the shoulders up to the head, light behind and the long hair of his chest in front.
    for i in range(41):
        t = i / 40
        x, y = 37 + (hx - 2.5 - 37) * math.pow(t, 0.9), 49 + dip + (hy + 1 - 49 - dip) * t
        half = 7.2 - 3.6 * math.pow(t, 0.8)
        for step in range(-15, 16):
            side = step / 15
            key = "high" if side < -0.55 else "body" if side < 0.35 else "shade"
            _dot(grid, x + side * half, y + side * half * 0.55, _COAT[key])
    for i, length in enumerate((7, 9, 8, 10, 8, 7, 6, 4)):
        x, y = 40 + i * 1.35, 53 + dip - i * 2.1
        _line(grid, (x, y - 2), (x + 1 + swing * 0.7, y + length - 3), _COAT[("high", "body", "shade")[i % 3]])

    # The head: skull and muzzle, ear, eye and nose.
    _between(
        grid,
        ((hx - 5, hy - 1), (hx - 2, hy - 4), (hx + 2, hy - 3.4), (hx + 6, hy - 0.4), (hx + 9, hy + 1)),
        ((hx - 5, hy + 2.6), (hx - 2, hy + 4), (hx + 2, hy + 4), (hx + 6, hy + 4), (hx + 9, hy + 3.4)),
        _COAT,
    )
    _line(grid, (hx - 3, hy - 3), (hx - 10, hy - 5), _COAT["high"], 2)
    _line(grid, (hx - 4, hy - 2), (hx - 9, hy - 4), "#e7a9a6")
    for x, y, colour in (
        (1, -1, _EYE),
        (2, -1, "#ffffff"),
        (1, 0, _EYE),
        (2, 0, _EYE),
        (0, -2, _COAT["shade"]),
        (9, 1, _NOSE),
        (9, 2, _NOSE),
        (8, 1, _NOSE),
        (6, 3, _COAT["deep"]),
        (7, 3, _COAT["deep"]),
    ):
        _dot(grid, hx + x, hy + y, colour)
    _antler(grid, (hx - 2, hy - 4), 1.0, _ANTLER_LIT if glow else _ANTLER, "#ffffff" if glow else _ANTLER_LIT)

    # The marks of the spirit on his flank, and what grows in his antlers.
    for x, y in (
        (10, 47),
        (13, 49),
        (16, 46),
        (19, 49),
        (22, 47),
        (25, 50),
        (28, 48),
        (31, 50),
        (17, 52),
        (24, 53),
        (33, 47),
    ):
        _dot(grid, x, y + dip, _ANTLER_LIT if glow else "#a9e3d3")
    for x, y, length in ((-6, -9, 5), (-11, -20, 7), (1, -13, 4)):
        for i in range(length):
            _dot(grid, hx - 2 + x + (i // 2 % 2), hy - 4 + y * _CROWN + i, _STEMS[i % 2])
    for (x, y), petal in (
        ((-10, -17), "#ff8fb4"),
        ((-5, -9), "#ffd45e"),
        ((-6, -30), "#c5a5ff"),
        ((2, -14), "#ff8a5c"),
        ((-16, -24), "#fff4e2"),
    ):
        for px, py in ((0, -1), (-1, 0), (1, 0), (0, 1)):
            _dot(grid, hx - 2 + x + px, hy - 4 + y * _CROWN + py, petal)
        _dot(grid, hx - 2 + x, hy - 4 + y * _CROWN, "#fff6d6")
    return grid


def landings() -> list[tuple[int, int]]:
    """The hooves that come down in a stride: (frame, x in the picture), the near and the far ones."""
    found: list[tuple[int, int]] = []
    for hip, offset in ((14.0, 0.0), (36.0, 0.25), (17.0, 0.5), (38.0, 0.75)):
        frame = round((1 - offset) % 1 * GAIT) % GAIT
        found.append((frame, round(hip + _step((frame / GAIT + offset) % 1)[0])))
    return sorted(found)


_PETALS = (
    ("#ff7aa8", "#ffc2d8", "#ffe27a"),  # pink
    ("#ff8a5c", "#ffc49a", "#fff0b0"),  # coral
    ("#ffd23f", "#fff09a", "#d9822b"),  # gold
    ("#a585ff", "#d8c8ff", "#ffe27a"),  # violet
    ("#62b8ff", "#c0e4ff", "#fff6d6"),  # sky
    ("#fff4e2", "#ffffff", "#ffc83d"),  # white
    ("#ea4f8b", "#ff9cc4", "#fff0b0"),  # magenta
    ("#ff5a4f", "#ff9b86", "#3a2430"),  # poppy
)


def _bloom(grid: Grid, x: int, y: int, kind: int, colours: tuple[str, str, str], open_: int) -> None:  # noqa: C901 - one picture, painted from back to front
    """A flower at the head of a stem, a bud (1), half open (2) or open (3)."""
    petal, light, heart = colours
    if open_ == 1:
        _dot(grid, x, y, petal)
        return
    if open_ == 2:
        for dx, dy in ((0, 0), (0, -1), (-1, 0)):
            _dot(grid, x + dx, y + dy, petal)
        return
    if kind == 0:  # a daisy
        for dx, dy in (
            (0, -2),
            (-2, 0),
            (2, 0),
            (0, 2),
            (-1, -1),
            (1, -1),
            (-1, 1),
            (1, 1),
            (-1, 0),
            (1, 0),
            (0, 1),
            (0, -1),
        ):
            _dot(grid, x + dx, y + dy - 1, light if dy < 0 else petal)
        _dot(grid, x, y - 1, heart)
    elif kind == 1:  # a tulip
        for dx, dy in ((-1, 0), (0, 0), (1, 0), (-1, -1), (0, -1), (1, -1), (-1, -2), (1, -2), (0, 1)):
            _dot(grid, x + dx, y + dy, light if dx == 1 else petal)
    elif kind == 2:  # a spire of small bells
        for i in range(6):
            _dot(grid, x + (i % 2) * 2 - 1, y + 3 - i, petal)
            _dot(grid, x, y + 3 - i, light if i > 3 else petal)
        _dot(grid, x, y - 3, light)
    elif kind == 3:  # a star
        for dx, dy in ((0, -1), (-1, 0), (1, 0), (0, 1)):
            _dot(grid, x + dx, y + dy, petal)
        _dot(grid, x, y, heart)
    else:  # a wide cup
        for dx in range(-2, 3):
            _dot(grid, x + dx, y - 1, light if abs(dx) == 2 else petal)
            if abs(dx) < 2:
                _dot(grid, x + dx, y, petal)
        _dot(grid, x, y - 2, heart)


def patch(kind: int) -> list[Grid]:
    """A patch of wild flowers in each step of its growth.

    The first four kinds are full bunches, the next three loose ones, the last three a few low flowers. Each has
    two colours of its own, so that a meadow of them has drifts of colour and not confetti.
    """
    chance = Random(7000 + kind)
    width, height, foot = 27, 24, 21
    count, tallest, spread = (9, 17, 9.0) if kind < 4 else (5, 13, 10.0) if kind < 7 else (3, 8, 8.0)
    mine = chance.sample(_PETALS, 2)
    shapes = [chance.randrange(5) for _ in range(2)]
    stems: list[tuple[int, int, int, int, tuple[str, str, str], str, float, float]] = []
    for i in range(count):
        side = (i + 0.5) / count * 2 - 1
        x = 13 + round(side * spread + chance.uniform(-1.4, 1.4))
        tall = max(4, round(tallest * (1 - 0.45 * abs(side)) * chance.uniform(0.55, 1.0)))
        which = 0 if chance.random() < 0.7 else 1
        green, late = chance.choice(_STEMS[:3]), chance.uniform(0, 0.7)
        stems.append(
            (x, foot + chance.randint(-2, 2), tall, shapes[which], mine[which], green, chance.uniform(-1.6, 1.6), late)
        )
    stems.sort(key=lambda stem: stem[1])
    # Tufts of grass round the stems, and bare ground between them.
    tufts = [(x + chance.choice((-2, -1, 1, 2)), at, chance.randint(2, 4)) for x, at, *_ in stems for _ in range(2)]
    frames: list[Grid] = []
    for step in range(GROWTH):
        grid = blank(width, height)
        for i, (x, at, blade) in enumerate(tufts):
            for y in range(min(step + 1, blade)):
                _dot(grid, x + (y == 3) * (1 if i % 2 else -1), at - y, _GRASS[min(2, y)])
        for x, at, tall, shape, colours, green, lean, late in stems:
            grown = min(1.0, max(0.0, (step + 1 - late) / (GROWTH - 1.2)))
            reach = max(1, round(tall * grown))
            for y in range(reach):
                _dot(grid, x + lean * y / tall, at - y, green)
                if y % 4 == 2 and grown > 0.45:
                    _dot(grid, x + lean * y / tall + (1 if y % 8 == 2 else -1), at - y, green)
            open_ = 3 if grown >= 0.97 else 2 if grown > 0.72 else 1 if grown > 0.45 else 0
            if open_:
                _bloom(grid, round(x + lean * reach / tall), at - reach, shape, colours, open_)
        frames.append(grid)
    return frames


_FIREWORKS = (
    ("#ff7aa8", "#ffd3e2"),
    ("#ffd23f", "#fff3b8"),
    ("#7fd8ff", "#e4f8ff"),
    ("#b494ff", "#e8dcff"),
    ("#8ff0a4", "#e2ffe6"),
)


def firework(kind: int) -> list[Grid]:
    """A burst in eight steps: a spark, a ring that opens, and embers that fall and go out."""
    colour, light = _FIREWORKS[kind % len(_FIREWORKS)]
    size, middle = 59, 27
    frames: list[Grid] = []
    for step in range(8):
        grid = blank(size, size)
        for ring, (rays, far, late) in enumerate(((24, 25.0, 0), (16, 17.0, 1), (9, 9.0, 1))):
            t = (step - late + 1) / 6
            if t <= 0:
                continue
            reach = far * (1 - (1 - min(t, 1.0)) * (1 - min(t, 1.0)))
            fall = max(0, step - 3) * max(0, step - 3) * 0.4
            for ray in range(rays):
                if step == 7 and (ray + ring) % 2:
                    continue
                angle = 2 * math.pi * (ray + ring * 0.5) / rays
                x, y = middle + 2 + reach * math.cos(angle), middle + reach * math.sin(angle) + fall
                tail = 0 if step > 5 else 3 if step < 4 else 2
                for back in range(tail, -1, -1):
                    r = max(0.0, reach - back * 1.3)
                    _dot(grid, middle + 2 + r * math.cos(angle), middle + r * math.sin(angle) + fall, colour)
                _dot(grid, x, y, light if step < 6 else colour)
        if step < 2:
            for dx in range(-1, 2):
                for dy in range(-1, 2):
                    _dot(grid, middle + 2 + dx, middle + dy, "#ffffff")
        frames.append(grid)
    return frames


def fire() -> list[Grid]:
    """The festival's fire, six frames."""
    frames: list[Grid] = []
    for f in range(6):
        grid = blank(27, 30)
        turn = 2 * math.pi * f / 6
        for x in range(27):
            for y in range(24):
                up = 24 - y
                sway = 1.7 * math.sin(turn + up * 0.42) * up / 20
                off = abs(x - 13 - sway)
                tongue = 2.6 * math.sin(turn * 2 + x * 1.3)
                edge = 9.2 * (1 - math.pow(up / (21 + tongue), 1.25)) if up < 21 + tongue else -1
                if edge < off:
                    continue
                heat = (edge - off) / 9.2 + (0.28 - up / 60)
                colour = (
                    "#fff6c8" if heat > 0.72 else "#ffd23f" if heat > 0.46 else "#ff9a3d" if heat > 0.2 else "#ee5a38"
                )
                _dot(grid, x, y + 1, colour)
        for i in range(3):  # sparks
            rise = (f * 2 + i * 5) % 12
            _dot(grid, 13 + 6 * math.sin(i * 2.4 + rise * 0.4), 9 - rise * 0.7, "#ffd98a")
        for x in range(3, 24):  # the logs, crossed
            _dot(grid, x, 25 + (x - 3) * 3 / 21, "#7a4f3a")
            _dot(grid, x, 26 + (x - 3) * 3 / 21, "#54352c")
            _dot(grid, 26 - x, 25 + (x - 3) * 3 / 21, "#8f5f44")
        for x in range(1, 26, 3):  # the ring of stones
            for dx in range(2):
                _dot(grid, x + dx, 28, "#8a8f9c")
                _dot(grid, x + dx, 29, "#5c6070")
        frames.append(grid)
    return frames


_LANTERNS = (
    ("#f2584b", "#ff9a7a", "#ffe3a8"),
    ("#f6b53c", "#ffd98a", "#fff6cf"),
    ("#f3ead2", "#fffaf0", "#ffe3a8"),
    ("#7f8fe0", "#b3bdf5", "#e9ecff"),
)


def lantern(kind: int) -> list[Grid]:
    """A paper lantern on its string, in two frames of flicker."""
    paper, light, heart = _LANTERNS[kind % len(_LANTERNS)]
    rows = [
        "....k....",
        "...kkk...",
        "..ppppp..",
        ".pphhhpp.",
        "pppphhppp",
        "ddddddddd",
        "pphhwhhpp",
        "pphwwwhpp",
        "ddddddddd",
        "pppphhppp",
        ".pphhhpp.",
        "..ppppp..",
        "...kkk...",
        "....t....",
        "....t....",
    ]
    frames: list[Grid] = []
    for flicker in range(2):
        colours = {
            "p": paper,
            "h": light if flicker == 0 else heart,
            "w": heart if flicker == 0 else "#ffffff",
            "k": "#3a2c33",
            "t": "#d9483c",
        }
        colours["d"] = _LANTERNS[kind % len(_LANTERNS)][0] if flicker else light
        frames.append(from_rows(rows, colours))
    return frames


def stone_lantern() -> list[Grid]:
    """The lantern that marks a grove, its flame in four frames."""
    rows = [
        ".......s.......",
        "......sss......",
        "......dsd......",
        "....ssssssl....",
        "..sssssssssll..",
        ".ssssssssssssl.",
        "ddddddddddddddd",
        "...dkkkkkkkd...",
        "...skfffffks...",
        "...skfwwwfks...",
        "...skfwwwfks...",
        "...skfffffks...",
        "...dkkkkkkkd...",
        ".ssssssssssssl.",
        "..ddddddddddd..",
        ".....dsssl.....",
        ".....dsssl.....",
        ".....dsmsl.....",
        ".....dmmsl.....",
        ".....dsssl.....",
        "....ddsssll....",
        "..dssssssssll..",
        ".dmmsssssssmml.",
        "mmmddddddddmmmm",
    ]
    frames: list[Grid] = []
    for f in range(4):
        flame, heart = (("#ffb648", "#fff0b8"), ("#ffc562", "#fff8d8"), ("#ffa93a", "#ffe79a"), ("#ffbe55", "#fff3c4"))[
            f
        ]
        colours = {
            "s": "#8d93a3",
            "l": "#b7bdca",
            "d": "#5e6376",
            "k": "#33374a",
            "m": "#5d8a63",
            "f": flame,
            "w": heart,
        }
        frames.append(from_rows(rows, colours))
    return frames


def garland() -> list[Grid]:
    """The cord the lanterns hang on, from one great tree to the other."""
    grid = blank(_CORD, _SAG + 4)
    for x in range(_CORD):
        t = x / _CORD
        y = _SAG * 4 * t * (1 - t)
        _dot(grid, x, y, "#8a7350" if x % 4 < 2 else "#5f4d3a")
    for x, y in GARLAND:
        _dot(grid, x, y + 1, "#5f4d3a")
    return [grid]


def _pulse(rows: list[list[str]], colours: dict[str, str]) -> list[Grid]:
    return [from_rows(frame, colours) for frame in rows]


def sparks() -> dict[str, list[Grid]]:
    """The small lights: a firefly, a star, a step of the path between two agents, and a note of the drum."""
    fly = {"h": "#8fae5a", "g": "#d9e07a", "w": "#fffbd0"}
    star = {"a": "#6f82b8", "b": "#b9c7ef", "w": "#ffffff"}
    step = {"a": "#3f7f7a", "b": "#7fd6c2", "w": "#e6fff6"}
    note = {"n": "#ffe3a8"}
    return {
        "firefly": _pulse(
            [["...", ".h.", "..."], [".h.", "hgh", ".h."], [".g.", "gwg", ".g."], [".h.", "hgh", ".h."]], fly
        ),
        "star": _pulse(
            [
                [".....", ".....", "..b..", ".....", "....."],
                [".....", "..a..", ".aba.", "..a..", "....."],
                ["..a..", "..b..", "abwba", "..b..", "..a.."],
                [".....", "..a..", ".aba.", "..a..", "....."],
            ],
            star,
        ),
        "step": _pulse([["aaa"], ["aba"], ["bwb"], ["aba"]], step),
        "note": _pulse([["..nn", "..n.", "nnn.", "nnn."], [".nnn", ".n.n", "nnnn", "n.nn"]], note),
    }


def tools() -> dict[str, list[Grid]]:
    """What the creatures of the festival have in front of them."""
    wood = {
        "w": "#9a6a48",
        "W": "#c08a5c",
        "d": "#6b4634",
        "m": "#fff7ea",
        "M": "#ffffff",
        "p": "#f7c6cf",
        "g": "#b9e0a0",
    }
    pond = {"g": "#5fa05f", "G": "#86c578", "d": "#3f7a52", "p": "#ff9fbf", "P": "#ffd3e2", "y": "#ffe27a"}
    mortar = [
        "..mMMMMm...",
        ".mMMmmMMm..",
        "WWWWWWWWWW.",
        ".wwWWWWwd..",
        ".wwwWWwwd..",
        "..wwWWwd...",
        "..dwwwdd...",
        ".wwWWWwwd..",
        "wwwwwwwwwd.",
    ]
    pounded = [
        "...........",
        "...mMMm....",
        "WWWWWWWWWW.",
        ".wwWWWWwd..",
        ".wwwWWwwd..",
        "..wwWWwd...",
        "..dwwwdd...",
        ".wwWWWwwd..",
        "wwwwwwwwwd.",
    ]
    dumplings = [
        "....mm....",
        "...mMMm...",
        "..mmmmmm..",
        ".mMMmmMMm.",
        "mmmmmmmmmm",
        "WWWWWWWWWW",
        ".dwwwwwwd.",
        "..wW..wW..",
        "..wW..wW..",
    ]
    pad = ["......P.......", ".....pPp......", "..GGGpyp.GGG..", "GGGGGGpGGGGGGG", "gGGGGG.GGGGGgg", "..dgggggggdd.."]
    return {
        "mortar": [from_rows(mortar, wood), from_rows(pounded, wood)],
        "dumplings": [from_rows(dumplings, wood)],
        "lily": [from_rows(pad, pond)],
    }


def every_sprite() -> dict[str, list[Grid]]:
    """All of them by name, in the order of the font."""
    walk = [stag(f / GAIT) for f in range(GAIT)]
    stand = [stag(None), stag(None, glow=True)]
    made: dict[str, list[Grid]] = {
        "stag": walk,
        "stag-left": [mirrored(g) for g in walk],
        "stag-stand": stand,
        "stag-stand-left": [mirrored(g) for g in stand],
    }
    several: list[tuple[str, int, Callable[[int], list[Grid]]]] = [
        ("flowers", PATCHES, patch),
        ("firework", len(_FIREWORKS), firework),
        ("lantern", len(_LANTERNS), lantern),
    ]
    for name, count, paint in several:
        made |= {f"{name}-{i}": paint(i) for i in range(count)}
    return made | {"garland": garland(), "fire": fire(), "stone-lantern": stone_lantern()} | sparks() | tools()
