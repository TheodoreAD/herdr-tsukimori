"""Make letters of all that moves in the clearing, and the table the mod finds them by.

As for the agent spirits (`creature_font.py`): Herdr swaps an element's text natively, so a sprite that is a
letter of a colour font moves without a script. Every letter is `EM` pixels high and stands on the lower edge,
so one text size draws them all in the same scale.
"""

# fontTools ships no type stubs, so everything it returns is unknown to the checker.
# pyright: reportMissingTypeStubs=false, reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportUnknownArgumentType=false, reportUnknownParameterType=false

from io import BytesIO

from .clearing_spirits import every_spirit
from .clearing_sprites import GAIT, GARLAND, GROWTH, STRIDE, Grid, every_sprite, landings
from .creature_font import NEEDED_ON_LINUX, names, set_colours

FAMILY = "Tsukimori Clearing 2"  # a changed font takes the next number, as creature_font.FAMILY says
EM = 80  # pixels
_FIRST = 0xE000
_SPIRITS = 0xE400  # and from here on in the order of the sidebar's font
_UNIT = 50  # font units per pixel; a letter as wide as the garland has to fit in 32,767
_BLEED = 2  # overlap, so neighbouring pixels leave no seam

type Box = tuple[int, int, int]  # left, right and the height of its upper edge, in pixels
type Shape = tuple[Box, ...]


def _shapes(grid: Grid) -> dict[str, Shape]:
    """The pixels of each colour, every run of a row as one box."""
    found: dict[str, list[Box]] = {}
    for y, row in enumerate(grid):
        x = 0
        while x < len(row):
            start, colour = x, row[x]
            while x < len(row) and row[x] == colour:
                x += 1
            if colour is not None:
                found.setdefault(colour, []).append((start, x, len(grid) - y))
    return {colour: tuple(found[colour]) for colour in sorted(found)}


def _glyph(shape: Shape, tall: int = 1):
    from fontTools.pens.ttGlyphPen import TTGlyphPen  # noqa: PLC0415 - a dev dependency, see creature_font

    pen = TTGlyphPen(None)
    for start, end, top in shape:
        left, right = start * _UNIT, end * _UNIT + _BLEED
        bottom = max(0, (top - tall) * _UNIT - _BLEED)
        pen.moveTo((left, bottom))
        pen.lineTo((left, top * _UNIT))
        pen.lineTo((right, top * _UNIT))
        pen.lineTo((right, bottom))
        pen.closePath()
    return pen.glyph()


def letters(creatures: str) -> dict[int, Grid]:
    """Every picture by its code point: the sprites, then the spirits made of the maps in `creatures`."""
    sprites = [grid for frames in every_sprite().values() for grid in frames]
    if _FIRST + len(sprites) > _SPIRITS:
        raise ValueError("the sprites run into the spirits' letters: raise _SPIRITS")
    spirits = {point - _FIRST + _SPIRITS: grid for point, grid in every_spirit(creatures).items()}
    return {_FIRST + i: grid for i, grid in enumerate(sprites)} | spirits


def build(creatures: str) -> bytes:
    """The TrueType font, byte for byte the same for the same pictures."""
    from fontTools.fontBuilder import FontBuilder  # noqa: PLC0415 - a dev dependency, see creature_font

    glyphs = {".notdef": _glyph(())}
    widths = {".notdef": EM * _UNIT}
    cmap: dict[int, str] = {}
    palette: dict[str, int] = {}
    stacks: dict[str, list[tuple[str, int]]] = {}
    outlines: dict[tuple[int, Shape], str] = {}  # a spirit has the same outlines in every colouring
    for point, grid in letters(creatures).items():
        wide, high = len(grid[0]), len(grid)
        cmap[point] = base = f"uni{point:04X}"
        glyphs[base] = _glyph(((0, wide, high),), high)  # what shows where colour is not supported: a box
        widths[base] = wide * _UNIT
        stacks[base] = []
        for colour, shape in _shapes(grid).items():
            name = outlines.setdefault((wide, shape), f"o{len(outlines)}")
            if name not in glyphs:
                glyphs[name] = _glyph(shape)
                widths[name] = wide * _UNIT
            stacks[base].append((name, palette.setdefault(colour, len(palette))))
    glyphs[NEEDED_ON_LINUX] = _glyph(())
    widths[NEEDED_ON_LINUX] = EM * _UNIT
    cmap[ord(NEEDED_ON_LINUX)] = NEEDED_ON_LINUX
    builder = FontBuilder(EM * _UNIT, isTTF=True)
    builder.setupGlyphOrder(list(glyphs))
    builder.setupCharacterMap(cmap)
    builder.setupGlyf(glyphs)
    # The left bearing is where the outline starts, or a renderer slides the outline (see creature_font).
    glyf = builder.font["glyf"]
    builder.setupHorizontalMetrics({name: (widths[name], getattr(glyf[name], "xMin", 0)) for name in glyphs})
    builder.setupHorizontalHeader(ascent=EM * _UNIT, descent=0)
    builder.setupNameTable(names(FAMILY))
    builder.setupOS2(sTypoAscender=EM * _UNIT, sTypoDescender=0, usWinAscent=EM * _UNIT, usWinDescent=0)
    builder.setupPost(keepGlyphNames=False)
    set_colours(builder, stacks)
    builder.setupCPAL([[(*(int(c[i : i + 2], 16) / 255 for i in (1, 3, 5)), 1.0) for c in palette]])
    builder.updateHead(created=0, modified=0)  # fixed, so an unchanged picture gives an unchanged file
    builder.font.recalcTimestamp = False
    out = BytesIO()
    builder.save(out)
    return out.getvalue()


def table() -> str:
    """The module the mod reads: where each sprite's letters start, how many there are, and their size."""
    lines = [
        "// Written by `inv herdr.render-clearing` from tasks/clearing_sprites.py. Change that, not this.",
        "",
        f'export const FAMILY = "{FAMILY}";',
        f"export const EM = {EM}; // pixels: the height of a letter, whatever the picture's own",
        f"export const SPIRITS = 0x{_SPIRITS:04x}; // the first spirit's letter; the rest as in shared/creature.js",
        f"export const GAIT = {GAIT}; // letters of one stride",
        f"export const STRIDE = {STRIDE}; // pixels the stag covers in it",
        f"export const GROWTH = {GROWTH}; // steps a patch of flowers grows in",
        "",
        "/** The hooves that land in a stride: the step of the gait, and where, in pixels from the picture's left. */",
        "export const LANDINGS = /** @type {const} */ ([",
        *(f"  [{frame}, {x}]," for frame, x in landings()),
        "]);",
        "",
        "/** Where the lanterns hang on the garland, in pixels from the picture's upper left. */",
        "export const GARLAND = /** @type {const} */ ([",
        *(f"  [{x}, {y}]," for x, y in GARLAND),
        "]);",
        "",
        "/** By name: the first letter's code point, the number of frames, the width and the height in pixels. */",
        "export const SPRITES = /** @type {const} */ ({",
    ]
    point = _FIRST
    for name, frames in every_sprite().items():
        key = f'"{name}"' if "-" in name else name
        lines.append(f"  {key}: [0x{point:04x}, {len(frames)}, {len(frames[0][0])}, {len(frames[0])}],")
        point += len(frames)
    return "\n".join([*lines, "});", ""])
