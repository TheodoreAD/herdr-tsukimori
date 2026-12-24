"""Build the pixel font Herdr draws agent states with, from `config/herdr-app/creatures.txt`.

A font because it is the one thing a Herdr mod can animate frame by frame: `.frames` cycles an
element's text natively. A **colour** font (COLR), because Herdr draws those in greyscale with their
own colours, where Windows puts ClearType's red and blue fringes on an ordinary glyph. So the colours
are baked in, one set for dark themes and one for light: one letter per appearance, creature, state
and frame. `config/herdr-app/shared/creature.js` computes the same code points.

`fontTools` is imported inside `build`, so importing `tasks` needs no dev dependency.
"""

# fontTools ships no type stubs, so everything it returns is unknown to the checker.
# pyright: reportMissingTypeStubs=false, reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportUnknownArgumentType=false, reportUnknownParameterType=false, reportMissingParameterType=false

from io import BytesIO
from itertools import cycle

# Herdr loads a font file once, by its path, and new files at the next change of the look. So a changed
# font takes the next number, here, in its file's name and in the two modules that draw with it, and
# shows without a restart.
FAMILY = "Tsukimori Spirits 10"
# On Linux Herdr drops a font without a PostScript name (`parse_names` in the fontdb crate), and one without
# a letter m (`load_family` in Herdr's vendor/gpui-pre-wgpu/src/cosmic_text_system.rs). It says neither, and
# draws the letters from any other font that has them. So `names` gives each of our fonts the first, and each
# has a blank m that nothing asks for.
NEEDED_ON_LINUX = "m"
STATES = ("working", "blocked", "done", "idle")
APPEARANCES = ("dark", "light")
# Each creature's own colour, dark and light, for where it shows as itself and not as a state: the
# animals in the sidebar forest. Their letters follow the states' ones, an appearance apart.
COATS = {
    "fox": ("#d98a45", "#b8651f"),
    "fawn": ("#c29a6b", "#93653a"),
    "bird": ("#7fa8c9", "#4f7ea6"),
    "snail": ("#c79bb5", "#9b6b8b"),
    "hedgehog": ("#9a8d7e", "#6f6355"),
    "mushroom": ("#cc6b5c", "#a8483b"),
    "frog": ("#a2c766", "#5d8c40"),
    "sprout": ("#cdbf8f", "#9a8a5a"),
    "owl": ("#b07f55", "#8a5a33"),
    "moth": ("#a99bd0", "#6f60a0"),
    "hare": ("#c2a888", "#8f7452"),
    "squirrel": ("#c4623a", "#a04a28"),
    "badger": ("#8b8d98", "#666874"),
    "boar": ("#a5764f", "#87603f"),
    "lynx": ("#d8b47c", "#a5814a"),
    "bear": ("#8790b0", "#5f6783"),
}
# The map characters each colour layer draws. A layer is stacked on the one before it.
LAYERS = ("B", "S", "H", "C", "W", "D", "P", "O", "L", "M")
FIRST_CODE_POINT = 0xE000
APPEARANCE_STEP = 0x100  # which is room for sixteen creatures

# The state colours of Herdr's own themes: graphite, ink and moss share theirs, paper has others.
# Idle is greyer than the theme's, which all but hides a small sleeping shape.
_STATE_COLOURS = {
    "dark": ("#e5c07b", "#f0705f", "#76a8ff", "#80848c"),
    "light": ("#9a6700", "#c93c2c", "#2f6fe4", "#8a8d93"),
}
# The colours that are the same in every state, in the order of LAYERS from cream on. On a pale sidebar
# the cream and a strong highlight vanish into the background, so both are held back there.
_ACCENTS = {
    "dark": ("#f1ede0", "#ffffff", "#17181d", "#f5a3a0", "#f0a04b", "#7fae5e", "#b9dc8c"),
    "light": ("#c9b68c", "#ffffff", "#2b2320", "#e88783", "#dd8326", "#5f8f45", "#8dbb62"),
}
_DIMMED = 0.3  # how far a sleeper's accents go toward its grey, so that it stays in the background
_LIT = {"dark": 0.5, "light": 0.22}  # how far the lit side goes toward the light

_SIZE = 13  # a map
_CANVAS = _SIZE + 2  # the glyph: a pixel of room all round for the map to move in
_UNIT = 100  # font units per pixel
_BLEED = 3  # overlap, so neighbouring pixels leave no seam
_ASCENT = 1300
FRAMES = 4  # of each state
# Where the map stands in each frame, (right, down) of the middle, and whether it faces the other way.
# A state moves as no other does: working circles, blocked paces and turns, done hops, idle stays where it is.
_MOTION = {
    "working": ((0, -1, False), (1, 0, False), (0, 1, False), (-1, 0, False)),
    "blocked": ((-1, 0, False), (1, 0, False), (1, 0, True), (-1, 0, True)),
    "done": ((0, 0, False), (0, -1, False), (0, 0, False), (0, -1, False)),
    "idle": ((0, 0, False),) * FRAMES,
}
# The "z" of each idle frame, on the canvas: rising, then gone.
# Clear of the creature: a map's top right corner is empty from its 8th column, the canvas's 9th is
# where a z may start, and the one between keeps a z from touching an ear.
_Z = ((3, 9), (2, 10), (0, 11), None)
_Z_SHAPE = ("BBBB", "..B.", ".B..", "BBBB")
_Z_ROWS, _Z_LEFT = 6, 7  # the corner of a map that the z's pass over, which an idle pose leaves empty

type Pose = list[str]


def parse(text: str) -> dict[str, Pose]:
    """The maps by title, such as `owl done`."""
    poses: dict[str, Pose] = {}
    title = ""
    for line in text.splitlines():
        if line.startswith("== "):
            title = line[3:].strip()
            poses[title] = []
        elif title and line.strip():
            poses[title].append(line.strip())
    for name, rows in poses.items():
        if len(rows) != _SIZE or any(len(row) != _SIZE for row in rows):
            raise ValueError(f"{name}: a map is {_SIZE} rows of {_SIZE} characters")
    return poses


def creatures(poses: dict[str, Pose]) -> list[str]:
    """Creature names in file order, which is their order in the font."""
    return list(dict.fromkeys(title.split()[0] for title in poses))


def _placed(rows: Pose, right: int, down: int, mirrored: bool) -> Pose:
    """The map on the canvas, moved from the middle."""
    canvas = [["."] * _CANVAS for _ in range(_CANVAS)]
    for y, row in enumerate(rows):
        for x, char in enumerate(row[::-1] if mirrored else row):
            canvas[y + 1 + down][x + 1 + right] = char
    return ["".join(row) for row in canvas]


def _with_z(canvas: Pose, at: tuple[int, int] | None) -> Pose:
    if at is None:
        return canvas
    out = [list(row) for row in canvas]
    for y, row in enumerate(_Z_SHAPE):
        for x, char in enumerate(row):
            if char != ".":
                out[at[0] + y][at[1] + x] = char
    return ["".join(row) for row in out]


def frames(poses: dict[str, Pose], creature: str, state: str) -> list[Pose]:
    """The animation frames of one state, each a canvas. Two or three maps are played there and back,
    four in turn, or by a sleeper as one slow breath, each held for its share of the frames."""
    title = f"{creature} {state}"
    maps = [poses[name] for name in (title, *(f"{title} {n}" for n in range(2, FRAMES + 1))) if name in poses]
    if state == "idle" and any(row[_Z_LEFT:].strip(".") for rows in maps for row in rows[:_Z_ROWS]):
        raise ValueError(f"{creature} idle: the top right is the z's, so leave it empty")
    if state == "blocked" and len(maps) == 1 and maps[0] == [row[::-1] for row in maps[0]]:
        raise ValueError(f"{creature} blocked: the same mirrored, so turning about would not show")
    beat = cycle([*maps, *maps[-2:0:-1]])
    played = [maps[i * len(maps) // FRAMES] if state == "idle" else next(beat) for i in range(FRAMES)]
    moved = [_placed(rows, *step) for rows, step in zip(played, _MOTION[state], strict=True)]
    return [_with_z(canvas, at) for canvas, at in zip(moved, _Z, strict=True)] if state == "idle" else moved


def code_point(appearance: int, creature: int, state: int, frame: int) -> int:
    return FIRST_CODE_POINT + appearance * APPEARANCE_STEP + (creature * len(STATES) + state) * FRAMES + frame


def mix(colour: str, toward: str, amount: float) -> str:
    pairs = [(int(colour[i : i + 2], 16), int(toward[i : i + 2], 16)) for i in (1, 3, 5)]
    return "#" + "".join(f"{round(a + (b - a) * amount):02x}" for a, b in pairs)


def colours(appearance: str, state: int, coat: tuple[str, str] | None = None) -> tuple[str, ...]:
    """One colour per layer: body, shade, lit side, then the accents. Shade leans cool, light warm. The
    body is the state's colour, or the creature's own where `coat` gives one."""
    body = _STATE_COLOURS[appearance][state] if coat is None else coat[APPEARANCES.index(appearance)]
    shade, lit = mix(body, "#151a38", 0.38), mix(body, "#fff6d6", _LIT[appearance])
    accents = _ACCENTS[appearance]
    if coat is None and STATES[state] == "idle":
        accents = tuple(
            colour if key == "D" else mix(colour, body, _DIMMED)
            for key, colour in zip(LAYERS[3:], accents, strict=True)
        )
    return body, shade, lit, *accents


def _glyph(rows: Pose, keys: str):
    """The pixels of `rows` drawn with any of `keys`, as one outline."""
    from fontTools.pens.ttGlyphPen import TTGlyphPen  # noqa: PLC0415 - a dev dependency, see the docstring

    pen = TTGlyphPen(None)
    for y, row in enumerate(rows):
        for x, char in enumerate(row):
            if char not in keys:
                continue
            left, top = x * _UNIT, _ASCENT - y * _UNIT
            right, bottom = left + _UNIT + _BLEED, top - _UNIT - _BLEED
            pen.moveTo((left, bottom))
            pen.lineTo((left, top))
            pen.lineTo((right, top))
            pen.lineTo((right, bottom))
            pen.closePath()
    return pen.glyph()


def _sets(creature: str) -> list[tuple[str, tuple[str, str] | None]]:
    """The colourings every letter comes in: by state for dark and light, then in the coat."""
    return [(appearance, coat) for coat in (None, COATS[creature]) for appearance in APPEARANCES]


def _letters(poses: dict[str, Pose]):
    """Every outline, the letter at each code point, each letter's coloured layers and the palette."""
    glyphs = {".notdef": _glyph([], "")}
    cmap: dict[int, str] = {}
    palette: list[str] = []
    stacks: dict[str, list[tuple[str, int]]] = {}
    if len(creatures(poses)) * len(STATES) * FRAMES > APPEARANCE_STEP:
        raise ValueError("more creatures than an appearance has code points: raise APPEARANCE_STEP, and in the mods")
    for c, creature in enumerate(creatures(poses)):
        for s, state in enumerate(STATES):
            for f, rows in enumerate(frames(poses, creature, state)):
                # The layers' outlines are shared by both appearances; only their colours differ.
                used = set("".join(rows))
                drawn = [(i, f"{creature}.{state}.{f}.{i}", keys) for i, keys in enumerate(LAYERS) if used & set(keys)]
                glyphs.update({name: _glyph(rows, keys) for _i, name, keys in drawn})
                for a, (appearance, coat) in enumerate(_sets(creature)):
                    point = code_point(a, c, s, f)
                    cmap[point] = base = f"uni{point:04X}"
                    # What a renderer without colour support would draw: the whole silhouette.
                    glyphs[base] = _glyph(rows, "".join(LAYERS))
                    stack: list[tuple[str, int]] = []
                    for i, name, _keys in drawn:
                        colour = colours(appearance, s, coat)[i]
                        if colour not in palette:
                            palette.append(colour)
                        stack.append((name, palette.index(colour)))
                    stacks[base] = stack
    glyphs[NEEDED_ON_LINUX] = _glyph([], "")
    cmap[ord(NEEDED_ON_LINUX)] = NEEDED_ON_LINUX
    return glyphs, cmap, stacks, palette


def names(family: str) -> dict[str, str]:
    """What a font is called, for `setupNameTable`."""
    return {"familyName": family, "styleName": "Regular", "psName": f"{family.replace(' ', '')}-Regular"}


def set_colours(builder, stacks: dict[str, list[tuple[str, int]]]) -> None:
    """Each letter's coloured layers, in both versions of the COLR table. On Linux Herdr draws a letter in
    colour only from version 1 (`has_glyph` in its vendor/gpui-pre-wgpu/src/colr.rs), and else as a plain
    silhouette. On Windows it asks for version 0 only (vendor/gpui-pre-windows/src/direct_write.rs)."""
    from fontTools.colorLib.builder import populateCOLRv0  # noqa: PLC0415 - a dev dependency, see the docstring
    from fontTools.ttLib.tables.otTables import PaintFormat  # noqa: PLC0415

    painted = {
        base: {
            "Format": PaintFormat.PaintColrLayers,
            "Layers": [
                {
                    "Format": PaintFormat.PaintGlyph,
                    "Glyph": name,
                    "Paint": {"Format": PaintFormat.PaintSolid, "PaletteIndex": colour, "Alpha": 1.0},
                }
                for name, colour in stack
            ],
        }
        for base, stack in stacks.items()
    }
    builder.setupCOLR(painted, version=1)
    populateCOLRv0(builder.font["COLR"].table, {**stacks}, builder.font.getReverseGlyphMap())


def build(text: str) -> bytes:
    """The TrueType font, byte for byte the same for the same maps."""
    from fontTools.fontBuilder import FontBuilder  # noqa: PLC0415 - a dev dependency, see the docstring

    glyphs, cmap, stacks, palette = _letters(parse(text))
    width = _CANVAS * _UNIT
    descent = _ASCENT - width
    builder = FontBuilder(width, isTTF=True)
    builder.setupGlyphOrder(list(glyphs))
    builder.setupCharacterMap(cmap)
    builder.setupGlyf(glyphs)
    # The left bearing is where the outline starts. A renderer slides an outline to its stated bearing,
    # so a stated 0 pulled every letter with an empty first column a pixel to the left, and a frame that
    # moved sideways was put back where it had been.
    glyf = builder.font["glyf"]
    builder.setupHorizontalMetrics({name: (width, getattr(glyf[name], "xMin", 0)) for name in glyphs})
    builder.setupHorizontalHeader(ascent=_ASCENT, descent=descent)
    builder.setupNameTable(names(FAMILY))
    builder.setupOS2(sTypoAscender=_ASCENT, sTypoDescender=descent, usWinAscent=_ASCENT, usWinDescent=-descent)
    builder.setupPost()
    set_colours(builder, stacks)
    builder.setupCPAL([[(*(int(c[i : i + 2], 16) / 255 for i in (1, 3, 5)), 1.0) for c in palette]])
    # Fixed times, so an unchanged map gives an unchanged file.
    builder.updateHead(created=0, modified=0)
    builder.font.recalcTimestamp = False
    out = BytesIO()
    builder.save(out)
    return out.getvalue()
