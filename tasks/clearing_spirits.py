"""The agent spirits for the clearing: each animation of `creature_font.py`, drawn again at twice the detail.

In the sidebar a spirit is 15 pixels wide. Blown up into a landscape painted in finer pixels it would look cut
out of another picture, so here it gets the landscape's own grain: every pixel becomes four, corners are
rounded by the scale2x rule, and the moon, at the upper right, lights the edge that faces it. A small
spirit (a subagent) is drawn from the plain letters, which at the same pixel size are half as large.
"""

from . import creature_font
from .clearing_sprites import Grid

LIGHT = {"dark": ("#fff3cf", 0.55), "light": ("#fffbea", 0.6)}
SHADE = {"dark": ("#0a1430", 0.3), "light": ("#5a4a78", 0.2)}
# The sidebar's cream is dark on a light theme, to show on a pale list. On grass the true one shows.
_CREAM = {"light": "#f8efd8"}
_GROUND = {"dark": "#10312f", "light": "#6f9f78"}  # the shadow at its feet


def _twice(rows: creature_font.Pose) -> creature_font.Pose:
    """Scale2x: a pixel becomes four, and a corner between two like neighbours is cut off round."""
    high, wide = len(rows), len(rows[0])

    def at(x: int, y: int) -> str:
        return rows[y][x] if 0 <= x < wide and 0 <= y < high else "."

    out: creature_font.Pose = []
    for y in range(high):
        top, low = "", ""
        for x in range(wide):
            here, up, down, left, right = at(x, y), at(x, y - 1), at(x, y + 1), at(x - 1, y), at(x + 1, y)
            round_ = up != down and left != right
            top += (left if round_ and left == up else here) + (right if round_ and up == right else here)
            low += (left if round_ and left == down else here) + (right if round_ and down == right else here)
        out += [top, low]
    return out


def large(rows: creature_font.Pose, colours: tuple[str, ...], appearance: str) -> Grid:
    """One frame at twice the detail, lit from the upper right."""
    fine = _twice(rows)
    size = len(fine)
    key = {mark: colours[i] for i, mark in enumerate(creature_font.LAYERS)}
    key["C"] = _CREAM.get(appearance, key["C"])

    def empty(x: int, y: int) -> bool:
        return not (0 <= x < size and 0 <= y < size) or fine[y][x] == "."

    grid: Grid = [[None] * size for _ in range(size)]
    # The shadow lies still while the spirit moves, a little to the left, away from the moon.
    for y, half in ((size - 3, 8), (size - 2, 10), (size - 1, 8)):
        for x in range(size // 2 - 1 - half, size // 2 - 1 + half):
            grid[y][x] = _GROUND[appearance]
    for y, row in enumerate(fine):
        for x, mark in enumerate(row):
            if mark == ".":
                continue
            colour = key[mark]
            if mark != "D":  # eyes and noses keep their black
                if empty(x + 1, y - 1) and (empty(x, y - 1) or empty(x + 1, y)):
                    colour = creature_font.mix(colour, *LIGHT[appearance])
                elif empty(x - 1, y + 1) and (empty(x, y + 1) or empty(x - 1, y)):
                    colour = creature_font.mix(colour, *SHADE[appearance])
            grid[y][x] = colour
    return grid


def every_spirit(text: str) -> dict[int, Grid]:
    """Each spirit in each state and frame, by the code point its plain letter has in the sidebar's font."""
    poses = creature_font.parse(text)
    made: dict[int, Grid] = {}
    for c, creature in enumerate(creature_font.creatures(poses)):
        for s, state in enumerate(creature_font.STATES):
            for f, rows in enumerate(creature_font.frames(poses, creature, state)):
                for a, appearance in enumerate(creature_font.APPEARANCES):
                    for coat, step in ((None, 0), (creature_font.COATS[creature], 2)):
                        colours = creature_font.colours(appearance, s, coat)
                        made[creature_font.code_point(a + step, c, s, f)] = large(rows, colours, appearance)
    return made
