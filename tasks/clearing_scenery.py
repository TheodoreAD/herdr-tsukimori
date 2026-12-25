"""The landscape of the moonlit clearing: what stands still, painted once per theme into a picture.

A picture because Herdr draws one for next to nothing, however much is on it, where a script would have to
paint it again at every redraw. It is written three times as large as it is painted, since Herdr smooths a
picture it has to enlarge. The mod places everything from the middle of the lower edge, so a smaller window
crops the sky and the sides.

Three rules keep it calm. Shades change in fine steps and never by a dither, which reads as a lattice on a
sharp screen. Detail comes in clumps, not in single pixels. And there is one light, the moon, at the upper
right: what faces it is lit, and shadows fall toward the viewer and to the left.
"""

import math
import struct
import zlib
from collections.abc import Callable, Sequence
from random import Random

WIDTH, HEIGHT = 800, 480  # in pixels of the painting
SCALE = 3
MIDDLE = WIDTH // 2
HORIZON = 226  # the row where the meadow starts
MOON = (MIDDLE + 130, 101, 40)  # its middle and radius
POND = (MIDDLE + 126, HORIZON + 62, 100, 20)  # its middle and half its width and height

type Ramp = Sequence[str]

_FINE = 3  # shades painted for each step between two colours of a ramp

THEMES: dict[str, dict[str, Ramp]] = {
    "dark": {
        "sky": ("#070b1e", "#0b1230", "#111d42", "#192c56", "#243f6b", "#355a80", "#4e7a92", "#729ea4", "#a0c0b4"),
        "moon": ("#d3bd84", "#e9d8a4", "#f8eec8", "#fffbe6"),
        "star": ("#4b5f88", "#a9bbd8", "#f4f6ff"),
        "hills": ("#1b3550", "#26455f", "#335a74", "#4a7588", "#6b959b"),
        "mist": ("#2f5569", "#44707f", "#639093"),
        "pines": ("#0c2530", "#13343e", "#1d4850", "#2f6564", "#4f8a7a"),
        "meadow": ("#0a2026", "#0f2d30", "#163e3a", "#205145", "#2f6a53", "#468562", "#6aa574"),
        "blade": ("#0d2b2e", "#1d4f45", "#357458", "#5c9d6c", "#98c98a"),
        "water": ("#0c2039", "#14334f", "#1f4b69", "#33687f", "#5a909a"),
        "glint": ("#8db9b4", "#d8dfb4", "#fff6cf"),
        "bark": ("#080f16", "#101a22", "#1b2930", "#2c3d40", "#475a53", "#768a70"),
        "leaf": ("#07151c", "#0c242a", "#133737", "#1f5046", "#357057", "#5d976a", "#94c285"),
        "stone": ("#1a2430", "#2c3a49", "#465968", "#6b8087", "#9fb3ac"),
        "cap": ("#2f7f80", "#6fd6c6", "#d3fff2"),
        "stem": ("#6f8f8a", "#d8ead9"),
        "petal": ("#5f77b5", "#93a9e0", "#d7e2ff"),
        "front": ("#040d13", "#08191f", "#0f2b2e"),
        "wood": ("#2a1c18", "#4a3226", "#6f4c36", "#97704e", "#c39a6c"),
        "dusk": ("#5c5470", "#9184a8", "#cfc4dc"),
        "hay": ("#4d3f26", "#8a7038", "#c9a95a"),
    },
    "light": {
        "sky": ("#8a8cc3", "#a19bcb", "#b9a9d0", "#d1b7d1", "#e5c5cd", "#f2d3c8", "#fae1c8", "#fdecd0", "#fff6df"),
        "moon": ("#e8cf98", "#f5e4bc", "#fdf3d8", "#fffcf0"),
        "star": ("#b3a9d6", "#eee8f6", "#ffffff"),
        "hills": ("#7587a8", "#8c98b9", "#a4a7c9", "#c0b8d6", "#e0cbd8"),
        "mist": ("#a7b3c4", "#cbc6d4", "#ecdcd8"),
        "pines": ("#456f74", "#58857f", "#719b8c", "#93b797", "#c0d6a6"),
        "meadow": ("#5f8f74", "#73a17d", "#8ab486", "#a1c691", "#b8d79d", "#cfe5ac", "#e6f2c2"),
        "blade": ("#568a70", "#78ab7d", "#9ac78c", "#c0dd9f", "#eef6c8"),
        "water": ("#7f9cc4", "#9ab4d3", "#b7cbe0", "#d5dee8", "#f0ebe6"),
        "glint": ("#f0e2d2", "#fbf0d6", "#fffbea"),
        "bark": ("#4a424c", "#5d5257", "#756764", "#908070", "#b19f84", "#d8c8a0"),
        "leaf": ("#3f6c62", "#52806e", "#69977a", "#86b087", "#a7ca95", "#c9e0a8", "#ebf4c6"),
        "stone": ("#77798c", "#9294a3", "#b0b2ba", "#cfcfcf", "#ede8dc"),
        "cap": ("#b8625f", "#ee9a90", "#ffd9cd"),
        "stem": ("#cbb9a4", "#fff8ea"),
        "petal": ("#c78fb0", "#efb7cb", "#fff0f0"),
        "front": ("#3f6c5c", "#4f7f68", "#669575"),
        "wood": ("#6b5146", "#86674f", "#a5835f", "#c4a279", "#e3c79b"),
        "dusk": ("#8f7ab0", "#b9a4d3", "#f1e6fa"),
        "hay": ("#a8874c", "#d3b469", "#f3dd9c"),
    },
}


def _mix(a: str, b: str, amount: float) -> bytes:
    pairs = [(int(a[i : i + 2], 16), int(b[i : i + 2], 16)) for i in (1, 3, 5)]
    return bytes(round(x + (y - x) * amount) for x, y in pairs)


def _hash(x: int, y: int, salt: int) -> float:
    n = (x * 374761393 + y * 668265263 + salt * 2147483647) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFF) / 0x1000000


def noise(x: float, y: float, salt: int) -> float:
    """Smooth noise from 0 to 1."""
    ix, iy = math.floor(x), math.floor(y)
    fx, fy = x - ix, y - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    top = _hash(ix, iy, salt) * (1 - fx) + _hash(ix + 1, iy, salt) * fx
    low = _hash(ix, iy + 1, salt) * (1 - fx) + _hash(ix + 1, iy + 1, salt) * fx
    return top * (1 - fy) + low * fy


def _clumps(x: float, y: float, salt: int) -> float:
    """Noise gathered into blotches, from -1 to 1."""
    value = noise(x, y, salt) * 0.68 + noise(x * 2.3, y * 2.3, salt + 1) * 0.32
    return max(-1.0, min(1.0, (value - 0.5) * 3.2))


class Painting:
    """A picture of palette numbers, with the few brushes the landscape needs."""

    def __init__(self, theme: str) -> None:
        self.palette: bytes = b""
        self._first: dict[str, int] = {}
        self._last: dict[str, int] = {}
        for name, ramp in THEMES[theme].items():
            self._first[name] = len(self.palette) // 3
            for i in range((len(ramp) - 1) * _FINE + 1):
                step = min(i // _FINE, len(ramp) - 2)
                self.palette += _mix(ramp[step], ramp[step + 1], i / _FINE - step)
            self._last[name] = len(self.palette) // 3 - 1
        self.rows: list[bytearray] = [bytearray(WIDTH) for _ in range(HEIGHT)]

    def dot(self, x: float, y: float, ramp: str, level: float) -> None:
        """One pixel in a shade of `ramp`, where 1.0 is its second colour and 1.33 a third of the way on."""
        column, row = math.floor(x), math.floor(y)
        if 0 <= column < WIDTH and 0 <= row < HEIGHT:
            first = self._first[ramp]
            self.rows[row][column] = min(self._last[ramp], max(first, first + round(level * _FINE)))

    def darken(self, x: float, y: float, steps: float) -> None:
        """Shadow: the pixel that is there, some shades down its own ramp."""
        column, row = math.floor(x), math.floor(y)
        if 0 <= column < WIDTH and 0 <= row < HEIGHT:
            value = self.rows[row][column]
            first = max(start for start in self._first.values() if start <= value)
            self.rows[row][column] = max(first, value - round(steps * _FINE))

    def lighten(self, x: float, y: float, steps: float) -> None:
        """Light: the pixel that is there, some shades up its own ramp."""
        column, row = math.floor(x), math.floor(y)
        if 0 <= column < WIDTH and 0 <= row < HEIGHT:
            value = self.rows[row][column]
            name = max((first, name) for name, first in self._first.items() if first <= value)[1]
            self.rows[row][column] = min(self._last[name], value + round(steps * _FINE))

    def png(self) -> bytes:
        def chunk(kind: bytes, body: bytes) -> bytes:
            return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))

        lines = bytearray()
        for row in self.rows:
            lines += (b"\0" + bytes(value for value in row for _ in range(SCALE))) * SCALE
        head = struct.pack(">IIBBBBB", WIDTH * SCALE, HEIGHT * SCALE, 8, 3, 0, 0, 0)
        body = zlib.compress(bytes(lines), 9)
        parts = chunk(b"IHDR", head) + chunk(b"PLTE", self.palette) + chunk(b"IDAT", body) + chunk(b"IEND", b"")
        return b"\x89PNG\r\n\x1a\n" + parts


def _hare(x: int, y: int) -> bool:
    """Whether a pixel, from the moon's middle, is part of the hare who pounds rice there."""

    def oval(cx: float, cy: float, rx: float, ry: float) -> bool:
        return math.hypot((x - cx) / rx, (y - cy) / ry) <= 1

    def stroke(ax: float, ay: float, bx: float, by: float, thick: float) -> bool:
        long = math.hypot(bx - ax, by - ay)
        t = min(1.0, max(0.0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (long * long)))
        return math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) <= thick

    body = oval(-9, 12, 8, 10) or oval(-4, -3, 6.2, 5.2) or oval(-17, 18, 3, 3) or oval(-5, 21, 9, 2.6)
    ears = stroke(-7, -8, -14, -21, 1.9) or stroke(-3, -8, -5, -23, 1.9)
    mallet = stroke(-4, 7, 10, -6, 1.4) or stroke(6, -11, 14, -3, 3.1)
    half = 8.5 if y < 11 else 6.5 - (y - 11) * 0.35 if y < 18 else 4 + (y - 18) * 0.7
    return body or ears or mallet or (8 <= y <= 23 and abs(x - 15) <= half)


def _sky(p: Painting) -> None:  # noqa: C901 - one picture, painted from back to front
    mx, my, radius = MOON
    for y in range(HORIZON + 11):
        base = 5.4 * math.pow(y / HORIZON, 1.5)
        for x in range(WIDTH):
            away = max(0.0, math.hypot(x - mx, (y - my) * 1.05) - radius)
            glow = 2.7 * math.exp(-away / 26) + 1.9 * math.exp(-away / 110)
            # The band of the galaxy, from the upper left down to the hills.
            band = math.exp(-(((y - 20 - x * 0.27) / 34) ** 2)) * (0.45 + 0.75 * noise(x / 23, y / 15, 8))
            p.dot(x, y, "sky", min(8.0, base + glow + band * 0.95))
    chance = Random(11)
    for i in range(330):
        x, y = chance.randrange(WIDTH), round(math.pow(chance.random(), 1.3) * (HORIZON - 46))
        if i % 2:  # half of them in the galaxy
            y = round(20 + x * 0.27 + chance.gauss(0, 17))
        if math.hypot(x - mx, y - my) < radius + 30 or not 0 <= y < HORIZON - 40:
            continue
        bright = chance.random()
        p.dot(x, y, "star", 2 if bright > 0.88 else 1 if bright > 0.6 else 0.3)
        if bright > 0.965:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                p.dot(x + dx, y + dy, "star", 0.6)
    for y in range(-radius, radius + 1):
        for x in range(-radius, radius + 1):
            r = math.hypot(x, y) / (radius + 0.35)
            if r <= 1:
                sea = 0.5 if _clumps((x + 90) / 15, (y + 40) / 13, 21) > 0.35 else 0
                p.dot(mx + x, my + y, "moon", 0.85 if _hare(x, y) else 3 - 0.8 * r**6 - sea)
    # Clouds in thin banks, flat below and ragged above, bright where they pass the moon.
    for cx, cy, long, high in (
        (mx - 96, 118, 62, 4),
        (mx + 92, 84, 48, 4),
        (mx + 26, 143, 112, 6),
        (190, 104, 80, 4),
        (320, 140, 74, 4),
        (70, 62, 60, 3),
    ):
        for x in range(round(cx - long), round(cx + long) + 1):
            t = 1 - ((x - cx) / long) ** 2
            top = high * math.sqrt(t) * (0.35 + 1.1 * noise(x / 9, cy, 9))
            for up in range(round(top) + 1):
                near = math.exp(-abs(x - mx) / 90)
                level = 3.0 + near * 3.6 + up / (top + 1) * (0.8 + near) - 1.6 * (1 - t)
                if up < top * 0.9 or noise(x / 3, 1.5, 10) > 0.5:
                    p.dot(x, cy - up, "sky", min(8.0, level))


def _hills(p: Painting) -> None:
    for layer, (rise, wide, salt) in enumerate(((78, 96, 31), (56, 70, 32), (36, 52, 33))):
        ridge = [
            noise(x / wide, 0.5, salt) * 0.68
            + noise(x / (wide / 3.1), 0.5, salt + 9) * 0.24
            + noise(x / 7, 0.5, salt + 17) * 0.08
            for x in range(WIDTH + 24)
        ]
        for x in range(WIDTH):
            top = HORIZON - round(rise * (0.35 + ridge[x] * 0.9))
            for y in range(top, HORIZON + 11):
                # Slopes that face the moon are lit, in folds that run down from the ridge.
                side = 1 if x < MOON[0] else -1
                bend = noise(x / 11, y / 8, salt + 21) * 15 - 7
                fold = min(WIDTH + 14, max(0, round(x + bend + side * (y - top) * 0.5)))
                slope = (ridge[fold + 9] - ridge[fold]) * side
                lit = max(0.0, 0.75 - (y - top) / 46) if slope < -0.012 else 0.0
                haze = max(0.0, (y - HORIZON + 34) / 34) * 1.3
                p.dot(x, y, "hills", 2.6 - layer + (lit if y - top > 1 else 1.1) + haze)
    # Mist that lies between the hills and the wood, in banks with round tops.
    for row, (high, wide, shade) in enumerate(((26, 34, 1.0), (15, 22, 1.7))):
        for x in range(WIDTH):
            top = high * (0.3 + 0.8 * noise(x / wide, 3.5, 36 + row)) + 3 * abs(math.sin(x / 9 + row))
            for y in range(HORIZON - round(top), HORIZON + 11):
                p.dot(
                    x, y, "mist", shade + 0.35 * _clumps(x / 30, y / 6, 38) - (0.35 if y == HORIZON - round(top) else 0)
                )


def _pine(p: Painting, x: int, foot: int, tall: int, shade: float, salt: int) -> None:
    """A conifer in tiers of boughs that hang, lit on the side of the moon."""
    side = 1 if x < MOON[0] else -1
    tiers = max(4, tall // 8)
    for i in range(tall):
        part = i / tall * tiers
        within = part - math.floor(part)
        half = tall * 0.2 * (0.18 + 0.82 * i / tall) * (0.42 + 0.68 * within) + 0.4
        for dx in range(-math.ceil(half) - 1, math.ceil(half) + 2):
            if abs(dx) > half + (_hash(x + dx, math.floor(part), salt) - 0.4) * 2.2 * within:
                continue
            across = dx * side / max(1.0, half)
            level = shade + (1.0 if across > 0.42 and within > 0.25 else 0.0) + (0.65 if across > 0.75 else 0.0)
            p.dot(x + dx, foot - tall + i, "pines", level - (0.45 if within < 0.2 and i > 6 else 0))


def _woods(p: Painting) -> None:
    chance = Random(41)
    for shade, low, high, step, sink in ((1.7, 22, 44, 8, 2), (0.9, 34, 66, 11, 6), (0.1, 52, 96, 15, 11)):
        x = -6
        while x < WIDTH + 6:
            # The wood opens toward the middle, where the moon looks in over the pond.
            open_ = max(0.0, 1 - abs(x - MIDDLE - 90) / 270)
            tall = round(chance.uniform(low, high) * (1 - 0.5 * open_))
            if shade > 1 or chance.random() > open_ * (1.2 if shade > 0.5 else 2.2):
                _pine(p, x, HORIZON + sink, tall, shade, 43)
            x += round(step * chance.uniform(0.6, 1.4))


def _pool(x: float, y: float) -> float:
    """How far from the moonlit middle of the meadow: 0 there, 1 at the edge of the light."""
    depth = (y - HORIZON) / (HEIGHT - HORIZON)
    return math.hypot((x - MIDDLE - 30) / 372, (depth - 0.42) / 0.66)


def _tuft(p: Painting, x: float, y: float, size: float, light: float, chance: Random) -> None:
    """A clump of grass: blades that lean out from one foot, dark at the root and lit at the tips."""
    blades = 3 + round(size * 1.3)
    for i in range(blades):
        lean = (i / (blades - 1) - 0.5) * 2 + chance.uniform(-0.25, 0.25)
        tall = max(2, round(size * (2.1 - abs(lean) * 0.7) * chance.uniform(0.8, 1.2)))
        for up in range(tall):
            t = up / tall
            p.dot(
                x + lean * size * (0.35 + t * t * 0.9), y - up, "blade", light + t * 1.5 - (0 if lean > -0.2 else 0.4)
            )


def _flower(p: Painting, x: float, y: float, size: float) -> None:
    for up in range(round(size * 2.2)):
        p.dot(x, y - up, "blade", 1.6)
    top = y - round(size * 2.2)
    p.dot(x, top, "petal", 2)
    if size > 1.5:
        for dx, dy in ((-1, 0), (1, 0), (0, -1)):
            p.dot(x + dx, top + dy, "petal", 1.3 if dx < 1 else 1.8)
        p.dot(x, top + 1, "petal", 0.4)


def _meadow(p: Painting) -> None:
    for y in range(HORIZON, HEIGHT):
        depth = (y - HORIZON) / (HEIGHT - HORIZON)
        grain = 4 + depth * 15  # what is near is larger
        for x in range(WIDTH):
            if y < HORIZON + 3 * noise(x / 40, 0.5, 51):
                continue
            light = 5.2 - 4.2 * math.pow(_pool(x, y), 1.4)
            light += _clumps(x / (grain * 3.4), y / (grain * 0.62), 52) * 0.42
            light += 0.33 if _clumps(x / (grain * 0.9), y / (grain * 0.24), 54) > 0.45 else 0.0
            p.dot(x, y, "meadow", light)
    chance = Random(55)
    spots = sorted(
        (HORIZON + 8 + math.pow(chance.random(), 0.75) * (HEIGHT - HORIZON - 10), chance.uniform(0, WIDTH))
        for _ in range(1500)
    )
    for y, x in spots:
        # Grass grows in drifts and leaves the middle of the light open.
        if noise(x / 34, y / 13, 56) + _pool(x, y) * 0.22 < 0.56:
            continue
        depth = (y - HORIZON) / (HEIGHT - HORIZON)
        light = 2.5 - 2.3 * min(1.0, _pool(x, y))
        _tuft(p, x, y, 1.1 + depth * 2.7, light, chance)
        if noise(x / 26, y / 11, 57) > 0.7:
            _flower(p, x + chance.uniform(-4, 4), y + 1, 1 + depth * 1.5)


def shadow(p: Painting, x: float, y: float, wide: float, high: float, steps: float) -> None:
    for dy in range(-math.ceil(high), math.ceil(high) + 1):
        for dx in range(-math.ceil(wide), math.ceil(wide) + 1):
            if math.hypot(dx / wide, dy / high) <= 1 + (noise((x + dx) / 5, (y + dy) / 2, 58) - 0.5) * 0.3:
                p.darken(x + dx, y + dy, steps)


def stone(p: Painting, x: int, y: int, wide: int, salt: int) -> None:
    """A boulder in facets, with moss on top and the grass before it."""
    tall = wide * 0.72
    side = 1 if x < MOON[0] else -1
    shadow(p, x - side * wide * 0.35, y + 1, wide * 1.25, max(1.6, wide * 0.2), 0.8)
    for dy in range(-round(tall), 1):
        half = wide * math.pow(max(0.0, 1 - math.pow(-dy / tall, 2.4)), 0.5) * (0.9 + 0.16 * noise(dy / 3, x, salt))
        for dx in range(-round(half), round(half) + 1):
            face = (
                side * dx / wide
                - dy / tall * 0.9
                + (noise((x + dx) / (wide * 0.5), (y + dy) / (wide * 0.4), salt) - 0.5) * 0.9
            )
            p.dot(x + dx, y + dy, "stone", 3.3 if face > 1.0 else 2.2 if face > 0.55 else 1.2 if face > 0 else 0.4)
            if -dy > tall * (0.66 + 0.2 * noise((x + dx) / 3, 0.5, salt + 1)):
                p.dot(x + dx, y + dy, "leaf", 4.6 if side * dx > 0 else 3.2)
    chance = Random(salt)
    for i in range(max(2, wide // 4)):
        _tuft(p, x - wide + i * 8 + chance.uniform(0, 4), y + 2, 1.6 + wide * 0.05, 0.9, chance)


def _pond(p: Painting) -> None:  # noqa: C901 - one picture, painted from back to front
    cx, cy, rx, ry = POND
    chance = Random(61)
    for y in range(cy - ry - 6, cy + ry + 7):
        for x in range(cx - rx - 12, cx + rx + 13):
            shore = math.hypot((x - cx) / rx, (y - cy) / ry) + (noise(x / 17, y / 6, 62) - 0.5) * 0.22
            depth = (y - cy + ry) / (2 * ry)
            if shore > 1.1:
                continue
            if shore > 1:  # the bank: dark under the far one, lit on the near one
                p.dot(x, y, "blade", 0.2 if depth < 0.45 else 2.6 if shore > 1.05 else 0.6)
                continue
            level = 2.9 - 2.5 * depth + (0.35 if _clumps(x / 20, y / 1.8, 63) > 0.3 else 0)
            # The wood on the far side stands in the water, upside down.
            if depth < 0.16 + 0.24 * noise(x / 6, 0.5, 66):
                level = 0.9
            p.dot(x, y, "water", level)
            # The moon lies on it in strokes that part as they come nearer.
            spread = 11 + 24 * depth
            off = abs(x - MOON[0] - 3 * math.sin(y * 0.9)) / spread
            if off < 1 and noise(x / 9, y * 0.95, 64) > 0.3 + off * 0.45:
                p.dot(x, y, "glint", 2.2 - off * 2.2)
    for dx, dy, wide in ((-52, 8, 7), (-38, 12, 5), (-63, 3, 4), (48, 10, 7), (62, 5, 5), (36, 14, 4)):  # lily pads
        for y in range(-2, 3):
            for x in range(-wide, wide + 1):
                if math.hypot(x / wide, y / 2.2) <= 1 and not (x > 0 and y == 0):
                    p.dot(cx + dx + x, cy + dy + y, "leaf", 4.8 if y < 0 else 3.4 if y < 2 else 1.8)
    for x, y in ((cx - 50, cy + 6), (cx + 50, cy + 8)):
        for dx, dy, level in (
            (0, -2, 2),
            (-1, -1, 1),
            (0, -1, 1.6),
            (1, -1, 2),
            (-2, 0, 0.6),
            (-1, 0, 1),
            (0, 0, 0),
            (1, 0, 1),
            (2, 0, 1.4),
        ):
            p.dot(x + dx, y + dy, "petal", level)
    for _ in range(26):  # reeds at both ends
        end = chance.choice((-1, 1))
        x, y = cx + end * rx * chance.uniform(0.86, 1.04), cy + chance.uniform(-ry * 0.6, ry * 0.2)
        tall = round(chance.uniform(9, 19))
        for up in range(tall):
            p.dot(x + end * up * up / 90, y - up, "blade", 0.5 + up / tall * (2 if end < 0 else 1.2))
        if chance.random() < 0.4:
            for up in range(4):
                p.dot(x + end * tall * tall / 90, y - tall - up, "bark", 3.4)
    for x, y, wide in (
        (cx - 92, cy + 15, 10),
        (cx - 78, cy + 20, 6),
        (cx + 84, cy + 18, 12),
        (cx + 101, cy + 9, 7),
        (cx + 14, cy + 25, 6),
    ):
        stone(p, x, y, wide, 65 + wide)


def _leaves(p: Painting, cx: float, cy: float, radius: float, light: float, chance: Random) -> None:
    """One bough of leaves: a ragged round of shade with a lit cap toward the moon."""
    side = 1 if cx < MOON[0] else -1
    for grow, level, shift in ((1.0, 0.0, 0.0), (0.8, 1.0, 0.16), (0.56, 2.0, 0.32), (0.3, 3.1, 0.46)):
        size = radius * grow
        mx, my = cx + side * radius * shift, cy - radius * shift * 0.8
        for _ in range(round(size * 5.2)):
            angle, reach = chance.uniform(0, 2 * math.pi), math.sqrt(chance.random()) * size
            x, y = mx + math.cos(angle) * reach * 1.3, my + math.sin(angle) * reach * 0.8
            for dx, dy in ((0, 0), (1, 0), (2, 0), (0, 1), (1, 1)):  # a leaf
                p.dot(x + dx * side, y + dy, "leaf", light + level + (0.3 if dy == 0 else 0))


def _crown(p: Painting, clumps: Sequence[tuple[float, float, float]], light: float, salt: int) -> None:
    """Boughs heaped into a crown, the low and shaded ones first."""
    chance = Random(salt)
    for cx, cy, radius in clumps:
        for i in range(-round(radius * 1.1), round(radius * 1.1)):  # what shows between them is dark
            for j in range(round(-radius * 0.55), round(radius * 0.55)):
                if math.hypot(i / radius / 1.2, j / radius * 1.6) < 0.84 + 0.12 * noise(i / 4, j / 4, salt):
                    p.dot(cx + i, cy + j, "leaf", light)
        boughs = [
            (chance.uniform(-1, 1), chance.uniform(-0.62, 0.62), chance.uniform(0.2, 0.34))
            for _ in range(round(radius * 0.8))
        ]
        for bx, by, size in sorted(boughs, key=lambda bough: -bough[1]):
            if math.hypot(bx, by) < 1.05:
                _leaves(p, cx + bx * radius * 1.2, cy + by * radius, size * radius, light + 0.6 - by * 0.7, chance)


def _limb(p: Painting, points: Sequence[tuple[float, float]], thick: float, salt: int) -> None:
    """A bough along a curve through three points, thinner toward its end, with moss that hangs from it."""
    (ax, ay), (bx, by), (cx, cy) = points
    steps = round(math.hypot(cx - ax, cy - ay) * 1.4)
    for i in range(steps + 1):
        t = i / steps
        x = (1 - t) ** 2 * ax + 2 * t * (1 - t) * bx + t * t * cx
        y = (1 - t) ** 2 * ay + 2 * t * (1 - t) * by + t * t * cy
        wide = max(1.5, thick * (1 - t * 0.8))
        for d in range(round(wide)):
            p.dot(x, y + d, "bark", 4.4 - d / wide * 3.6)
        if _hash(i, 1, salt) > 0.84 and t < 0.9:
            for down in range(round(3 + 15 * _hash(i, 2, salt))):
                p.dot(x + math.sin(down / 4) * 0.8, y + wide + down, "leaf", 3.4 - down * 0.12)


def _great_tree(p: Painting, foot: tuple[int, int], girth: int, lean: float, salt: int) -> None:
    """An old tree that goes up out of the picture: furrowed bark, a lit edge, and roots that hold the ground."""
    fx, fy = foot
    toward = 1 if fx < MOON[0] else -1
    shadow(p, fx - toward * girth * 0.7, fy + 8, girth * 2.3, 13, 0.9)
    roots = [(-1.0, 1.5, 8), (-0.62, 0.95, 15), (-0.1, 0.35, 19), (0.45, 0.8, 17), (0.95, 1.6, 9)]
    for start, reach, drop in roots:
        long = girth * reach
        out = 1 if start > 0 else -1
        for i in range(round(long * 1.5)):
            t = i / (long * 1.5)
            x = fx + start * girth * 0.5 + out * t * long
            y = fy - 14 * (1 - t) ** 2 + drop * t
            wide = max(1.5, girth * 0.2 * math.pow(1 - t, 0.8))
            for d in range(round(wide)):
                p.dot(x, y + d, "bark", (4.2 if out == toward else 2.8) - d / wide * 3.0)
    for y in range(fy + 3):
        up = (fy - y) / fy
        half = girth * (0.62 + 0.3 * (1 - up) ** 2 + 0.75 * math.exp(-max(0.0, up) * 26)) / 2
        middle = fx + lean * up * fy + 5 * math.sin(up * 7 + salt)
        for x in range(round(middle - half), round(middle + half) + 1):
            across = (x - middle) / half * toward
            # Furrows run up the trunk, closer together toward its edges, as on anything round.
            turn = math.asin(max(-1.0, min(1.0, across))) * girth * 0.16 + 1.6 * noise(y / 26, across * 2, salt)
            ridge = noise(turn, y / 40, salt + 2)
            level = 1.5 + across * 1.2 + (0.8 if ridge > 0.62 else -0.7 if ridge < 0.4 else 0)
            if across > 0.86:
                level = 4.8  # the edge the moon catches
            elif across < -0.8:
                level = 0.5
            p.dot(x, y, "bark", level)
            # Moss wraps the lit side in long tongues and thickens toward the foot.
            tongue = noise(across * 3 + 9, y / 34, salt + 4) * 0.7 + 0.3 * noise(across * 9, y / 9, salt + 5)
            if across > 0.12 and tongue > 0.6 - 0.16 * (1 - up):
                p.dot(x, y, "leaf", 2.4 + across * 1.8 + (0.9 if noise(x / 2.4, y / 2.4, salt + 6) > 0.6 else 0))
    chance = Random(salt)
    for i in range(9):
        _tuft(p, fx + (i / 8 - 0.5) * girth * 2.4, fy + 8 + 7 * abs(i / 8 - 0.5), 3, 0.7, chance)


def mushrooms(p: Painting, spots: Sequence[tuple[int, int, int]]) -> None:
    """Mushrooms that glow, and light the grass round their feet."""
    for x, y, size in spots:
        for dy in range(-3, 4):
            for dx in range(-size * 3, size * 3 + 1):
                if math.hypot(dx / (size * 3), dy / 3.2) < 1:
                    p.dot(x + dx, y + dy, "meadow", 3.2 if math.hypot(dx / (size * 2), dy / 2.2) < 1 else 2.5)
        for up in range(size + 2):
            p.dot(x, y - up, "stem", 1)
            p.dot(x + 1, y - up, "stem", 0.3)
        for dy in range(size + 1):
            half = (size + 1) * math.sqrt(1 - ((size - dy) / (size + 1)) ** 2) + 0.4
            for dx in range(-round(half), round(half) + 2):
                light = 2 if dy < size * 0.55 and 0 <= dx <= half * 0.6 else 1 if dy < size else 0
                p.dot(x + dx, y - size * 2 - 1 + dy, "cap", light)


def _fern(p: Painting, x: float, y: float, size: float, shade: float) -> None:
    for frond in range(-4, 5):
        long = size * (1 - abs(frond) * 0.07)
        for i in range(round(long)):
            t = i / long
            fx = x + frond * long * 0.19 * t * (1 + 0.7 * t)
            fy = y - long * 0.95 * t + abs(frond) * long * 0.075 * t * t * 1.6
            p.dot(fx, fy, "front", shade + 0.5)
            if i % 3 == 0 and i > 3:
                leaf = max(1, round(size * 0.15 * math.sin(math.pi * min(1.0, t * 0.85 + 0.15))))
                for d in range(1, leaf + 1):
                    p.dot(fx + d, fy + d * 0.45 + frond * 0.1 * d, "front", shade + 0.9)
                    p.dot(fx - d, fy + d * 0.45 - frond * 0.1 * d, "front", shade)


def _front(p: Painting) -> None:
    """Grass and ferns right before the viewer, dark, which frame the lower edge."""
    chance = Random(81)
    for row, (shade, more) in enumerate(((0.9, 9), (0.0, 0))):
        x = -4.0
        while x < WIDTH + 4:
            edge = abs(x - MIDDLE) / MIDDLE
            tall = more + 5 + 26 * math.pow(edge, 2.4) + 9 * noise(x / 23, row, 82) + chance.uniform(0, 5)
            lean = chance.uniform(-1, 1) * tall * 0.3
            for up in range(round(tall)):
                t = up / tall
                wide = 2 if t < 0.55 else 1
                for d in range(wide):
                    p.dot(x + lean * t * t + d, HEIGHT - 1 - up, "front", shade + (0.7 if t > 0.75 else 0))
            x += chance.uniform(1.2, 2.6)
    for x, size, shade in ((34, 62, 0.6), (92, 46, 0.3), (6, 44, 0.0), (706, 50, 0.4), (764, 66, 0.6), (796, 44, 0.0)):
        _fern(p, x, HEIGHT + 2, size, shade)


def _nothing(_p: Painting) -> None:
    pass


def paint(
    theme: str, on_meadow: Callable[[Painting], None] = _nothing, by_trees: Callable[[Painting], None] = _nothing
) -> bytes:
    """The whole landscape in one theme, as a PNG. `on_meadow` paints before the great trees, `by_trees` after them."""
    p = Painting(theme)
    layers: list[Callable[[Painting], None]] = [_sky, _hills, _woods, _meadow, _pond, on_meadow]
    for layer in layers:
        layer(p)
    left, right = MIDDLE - 274, MIDDLE + 286
    _crown(p, [(left + 74, 14, 38), (left + 128, 0, 30), (right - 76, 10, 38), (right - 122, -4, 26)], 0.4, 71)
    _great_tree(p, (left, 330), 58, -0.02, 72)
    _great_tree(p, (right, 306), 46, 0.03, 73)
    _limb(p, ((left + 12, 142), (left + 58, 118), (left + 108, 84)), 12, 74)
    _limb(p, ((left - 16, 172), (left - 44, 158), (left - 76, 124)), 9, 75)
    _limb(p, ((right - 8, 116), (right - 46, 104), (right - 92, 70)), 10, 76)
    _limb(p, ((right + 12, 156), (right + 40, 142), (right + 64, 112)), 8, 77)
    _crown(p, [(left + 112, 78, 22), (left - 74, 116, 24), (right - 92, 66, 20), (right + 62, 104, 22)], 0.9, 78)
    _crown(
        p,
        [
            (left - 52, 40, 46),
            (left + 28, 24, 44),
            (left + 84, 40, 28),
            (right + 44, 30, 44),
            (right - 20, 18, 40),
            (right - 58, 40, 24),
        ],
        1.0,
        79,
    )
    for x, y, wide, salt in (
        (left + 70, 360, 17, 91),
        (left + 94, 367, 9, 92),
        (right - 62, 340, 14, 93),
        (right - 82, 347, 8, 94),
    ):
        stone(p, x, y, wide, salt)
    mushrooms(
        p,
        [
            (left + 42, 352, 4),
            (left + 50, 357, 3),
            (left - 42, 346, 5),
            (right - 38, 328, 4),
            (right - 45, 333, 3),
            (left + 112, 374, 3),
        ],
    )
    by_trees(p)
    _front(p)
    return p.png()
