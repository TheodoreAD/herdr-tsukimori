"""The six places of the clearing where a project's sessions gather, painted into the landscape.

A place is told by what is there: a log by a fire, lily pads on the pond, a ring of mushrooms, a drift of flowers, a
moonlit spot at the back that fireflies circle, mossy stones. `PLACES` says where each is and where its creatures sit.
The painter reads it here and the mod from the table that `table()` writes, so a creature on the pond has a pad.

The light over a place is a small picture of its own, because the mod shows it only while somebody is there.
"""

import math
import struct
import zlib
from collections.abc import Sequence
from random import Random
from typing import NamedTuple

from .clearing_scenery import Painting, mushrooms, noise, paint, shadow, stone

type Spot = tuple[int, int]


class Place(NamedTuple):
    middle: Spot
    half: Spot  # of its width and height
    sign: Spot  # the foot of the post with the project's name
    seats: tuple[Spot, ...]  # from the middle, in the order they fill
    beside: tuple[Spot, ...]  # on the grass round it, once the seats are taken
    glow: tuple[str, float, Spot]  # the light over it: its colour, how strong, and half its width and height


PLACES: dict[str, Place] = {
    "fire": Place(
        (374, 390),
        (104, 42),
        (374, 352),
        ((-106, -8), (-60, -30), (46, -32), (74, -8), (-92, 17), (-46, 36), (28, 36), (74, 18)),
        ((-110, 42),),
        ("#ffab4a", 0.32, (128, 54)),
    ),
    "pond": Place(
        (526, 288),
        (100, 22),
        (446, 320),
        ((-84, -5), (-38, 9), (4, -6), (50, 8), (62, -10)),
        ((-36, 40), (12, 40), (60, 40)),
        ("#bfe2ff", 0.16, (100, 22)),
    ),
    "ring": Place(
        (156, 356),
        (64, 34),
        (210, 326),
        ((-22, -14), (22, -6), (-24, 18), (22, 20), (-2, 38)),
        (),
        ("#6fd6c6", 0.3, (70, 42)),
    ),
    "flowers": Place(
        (592, 392),
        (62, 34),
        (594, 355),
        ((-36, -8), (12, -10), (-42, 19), (10, 20), (-14, 40)),
        (),
        ("#cfc4dc", 0.14, (62, 34)),
    ),
    "fireflies": Place(
        (300, 283),
        (62, 24),
        (300, 256),
        ((-42, -2), (8, -8), (-12, 18), (40, 14)),
        ((-66, 22),),
        ("#ffe27a", 0.2, (70, 32)),
    ),
    "stones": Place(
        (164, 428),
        (52, 20),
        (216, 422),
        ((-34, -4), (14, 6), (-30, 22)),
        ((20, 28),),
        ("#b9d6c0", 0.14, (52, 20)),
    ),
}


def _lit(p: Painting, place: Place, by: Spot, steps: float) -> None:
    """A pool of moonlight: the grass that is there, some shades up its own ramp."""
    (x, y), (rx, ry) = place.middle, place.half
    x, rx = x + by[0], rx + by[1]
    for b in range(-ry, ry + 1):
        for a in range(-rx, rx + 1):
            far = math.hypot(a / rx, b / ry) + (noise((x + a) / 11, (y + b) / 5, 31) - 0.5) * 0.3
            if far < 1:
                p.lighten(x + a, y + b, steps * min(1.0, (1 - far) * 1.8))


def _log(p: Painting, x: int, y: int, wide: int, salt: int) -> None:
    """A fallen trunk with moss, lit from the upper right, and its cut end."""
    for a in range(wide):
        bow = round(2 * math.sin(math.pi * a / wide))
        for b in range(9):
            p.dot(x + a, y - 8 + b - bow, "wood", 3.4 - b * 0.42 + (noise(a / 7, b / 1.6, salt) - 0.5) * 1.5)
        if noise(a / 6, 0.5, salt + 1) > 0.45:
            for b in range(2 + round(2 * noise(a / 3, 2.5, salt))):
                p.dot(x + a, y - 9 + b - bow, "leaf", 4.4 - b)
    for b in range(-4, 5):
        for a in range(-3, 4):
            far = math.hypot(a / 3, b / 4.4)
            if far <= 1:
                p.dot(x + wide + a, y - 4 + b, "wood", 3.9 if far < 0.35 else 2.4 if far < 0.65 else 4)


def _pads(p: Painting, place: Place) -> None:
    for dx, dy in place.seats:
        x, y = place.middle[0] + dx, place.middle[1] + dy
        for b in range(-4, 5):
            for a in range(-13, 14):
                if math.hypot(a / 13, b / 4.2) <= 1 and not (a > 4 and abs(b) < a / 7):
                    p.dot(x + a, y + b, "leaf", 5.2 if b < -1 else 4.2 if b < 2 else 2.4)


def _petals(p: Painting, x: float, y: float, size: float, lean: float) -> None:
    """A quiet flower, in the meadow's own dim light."""
    tall = round(size * 2.1)
    for up in range(tall):
        p.dot(x + lean * up / tall, y - up, "blade", 1.2 + up / tall)
    head, top = x + lean, y - tall
    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        p.dot(head + dx, top + dy, "dusk", 1.5 if dy < 0 or dx > 0 else 0.8)
    p.dot(head, top, "dusk", 2)


def _drift(p: Painting, place: Place) -> None:
    (x, y), (rx, ry) = place.middle, place.half
    chance = Random(5)
    spots: list[tuple[float, float]] = []
    for _ in range(1100):
        way, far = chance.uniform(0, 2 * math.pi), chance.gauss(1.0, 0.16)
        px, py = x + 8 + math.cos(way) * rx * far, y + 2 + math.sin(way) * (ry + 6) * far
        if noise(px / 13, py / 7, 77) > 0.42 and y - 52 < py < y + 62:
            spots.append((py, px))
    for py, px in sorted(spots)[::3]:
        _petals(p, px, py, 1.4 + (py - 330) / 150, chance.uniform(-1, 1))


def _gathering(p: Painting) -> None:
    """All six, whoever is there: the landscape does not change while somebody looks at it."""
    fire = PLACES["fire"]
    _lit(p, fire, (0, 6), 1.0)
    shadow(p, fire.middle[0] - 4, fire.middle[1] - 8, 34, 5, 0.9)
    _log(p, fire.middle[0] - 34, fire.middle[1] - 14, 66, 5)
    _pads(p, PLACES["pond"])
    ring = PLACES["ring"]
    _lit(p, ring, (14, 0), 0.9)
    _lit(p, PLACES["flowers"], (8, -4), 0.8)
    _drift(p, PLACES["flowers"])
    _lit(p, PLACES["fireflies"], (8, 0), 0.9)
    stones = PLACES["stones"]
    _lit(p, stones, (6, 0), 1.0)
    for i, (dx, dy, wide) in enumerate(
        ((-58, -8, 9), (-46, -17, 11), (-22, -22, 9), (4, -20, 12), (30, -15, 9), (46, -4, 8))
    ):
        stone(p, stones.middle[0] + dx, stones.middle[1] + dy, wide, 140 + i)


def _ring(p: Painting) -> None:
    """After the great tree, whose roots reach into it."""
    (x, y), (rx, ry) = PLACES["ring"].middle, PLACES["ring"].half
    ways = [2 * math.pi * i / 15 for i in range(15)]
    spots = [
        (round(x + 14 + math.cos(way) * rx), round(y + 4 + math.sin(way) * (ry + 2)), 2 + i % 3 % 2)
        for i, way in enumerate(ways)
    ]
    mushrooms(p, sorted(spots, key=lambda spot: spot[1]))


def landscape(theme: str) -> bytes:
    """The clearing with its six places, as a PNG."""
    return paint(theme, on_meadow=_gathering, by_trees=_ring)


def _picture(rows: Sequence[Sequence[bytes]]) -> bytes:
    """A PNG with transparency, three times as large as it is drawn, as the landscape is."""
    lines = b"".join((b"\0" + b"".join(pixel * 3 for pixel in row)) * 3 for row in rows)

    def chunk(kind: bytes, body: bytes) -> bytes:
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))

    head = struct.pack(">IIBBBBB", len(rows[0]) * 3, len(rows) * 3, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", head) + chunk(b"IDAT", zlib.compress(lines, 9)) + chunk(b"IEND", b"")


LEAVES = ((4, 1), (10, 2), (24, 4), (48, 7))  # how many lie there, and how high, the longer a session has been done
TURNS = 2  # so that two neighbours have not the same


def leaves(heap: int, turn: int) -> bytes:
    """The leaves that gather on a session that has finished."""
    count, high = LEAVES[heap]
    wide, tall = 26, 10
    rows = [[b"\0\0\0\0"] * wide for _ in range(tall)]
    chance = Random(31 * heap + turn)
    for _ in range(count):
        up = math.pow(chance.random(), 1.6) * high
        half = 10 * (1 - up / (high + 3))
        x, y = wide // 2 + round(chance.uniform(-half, half)), tall - 2 - round(up)
        colour = chance.choice(("#d98a3a", "#b9632b", "#e8b04a", "#9c4a2a"))
        lit = "#f0c46a" if colour == "#e8b04a" else colour
        for dx, dy, shade in ((0, 0, colour), (1, 0, colour), (1, -1, lit)):
            if 0 <= x + dx < wide and 0 <= y + dy < tall:
                rows[y + dy][x + dx] = bytes.fromhex(shade[1:]) + b"\xff"
    return _picture(rows)


def light(name: str) -> bytes:
    """The light over a place, in five steps, so that it belongs to the pixels round it. A PNG with transparency."""
    colour, strongest, (rx, ry) = PLACES[name].glow
    x, y = PLACES[name].middle
    rgb = bytes(int(colour[i : i + 2], 16) for i in (1, 3, 5))
    rows: list[list[bytes]] = []
    for b in range(-ry, ry + 1):
        row: list[bytes] = []
        for a in range(-rx, rx + 1):
            far = math.hypot(a / rx, b / ry) + (noise((x + a) / 9, (y + b) / 5, 9) - 0.5) * 0.16
            row.append(rgb + bytes([round(max(0.0, round((1 - far) * 5) / 5) * strongest * 255)]))
        rows.append(row)
    return _picture(rows)


def table() -> str:
    """The module the mod reads: where each place is, and where in it a creature sits."""

    def spots(at: Spot, some: tuple[Spot, ...]) -> str:
        """As Biome formats a list of pairs: more than one stand on lines of their own."""
        pairs = [f"[{at[0] + dx}, {at[1] + dy}]" for dx, dy in some]
        return "".join(f"\n      {pair}," for pair in pairs) + "\n    " if len(pairs) > 1 else "".join(pairs)

    lines = [
        "// Written by `inv herdr.render-clearing` from tasks/clearing_places.py. Change that, not this.",
        "",
        "/** By name: its middle, half its size, half the size of its light, its sign, and where somebody sits. */",
        "export const PLACES = /** @type {const} */ ({",
    ]
    for name, place in PLACES.items():
        lines += [
            f"  {name}: {{",
            f"    middle: [{place.middle[0]}, {place.middle[1]}],",
            f"    half: [{place.half[0]}, {place.half[1]}],",
            f"    light: [{place.glow[2][0]}, {place.glow[2][1]}],",
            f"    sign: [{place.sign[0]}, {place.sign[1]}],",
            f"    seats: [{spots(place.middle, place.seats)}],",
            f"    beside: [{spots(place.middle, place.beside)}],",
            "  },",
        ]
    return "\n".join([*lines, "});", ""])
