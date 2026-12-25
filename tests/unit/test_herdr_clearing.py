"""The pictures of the moonlit clearing: what is committed is what the code draws, and the drawing keeps the
promises the mod builds on (hooves that stand still, one letter for every frame, a layout that has a place
for it).
"""

# fontTools ships no type stubs.
# pyright: reportMissingTypeStubs=false, reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportUnknownArgumentType=false

import json
import re
import zlib
from io import BytesIO
from typing import cast

import pytest
from fontTools.ttLib import TTFont

from tasks import clearing_font, clearing_places, clearing_scenery, clearing_sprites, creature_font, herdr

_MOD = herdr._REPO_ROOT / "config/herdr-app/mods/tsukimori-clearing"
_MAPS = (herdr._REPO_ROOT / herdr._CREATURE_MAPS).read_text(encoding="utf-8")
_REDRAW = "run `inv herdr.render-clearing`"
_GROUND = 72  # the row of the stag's picture his hooves stand on


def _unpacked(png: bytes) -> tuple[list[tuple[bytes, bytes]], bytes]:
    """The chunks of a PNG and its pixels: another zlib packs the same pixels into other bytes."""
    chunks: list[tuple[bytes, bytes]] = []
    packed, at = b"", 8
    while at < len(png):
        size = int.from_bytes(png[at : at + 4], "big")
        kind, body = png[at + 4 : at + 8], png[at + 8 : at + 8 + size]
        if kind == b"IDAT":
            packed += body
        else:
            chunks.append((kind, body))
        at += size + 12
    return chunks, zlib.decompress(packed)


def test_the_committed_font_and_table_are_what_the_code_draws():
    font = herdr._REPO_ROOT / herdr._CLEARING_FONT

    assert font.read_bytes() == clearing_font.build(_MAPS), _REDRAW
    assert (_MOD / "core/sprites.js").read_text(encoding="utf-8") == clearing_font.table(), _REDRAW
    assert font.stem == clearing_font.FAMILY.lower().replace(" ", "-")


@pytest.mark.parametrize("theme", ["dark", "light"])
def test_the_committed_landscape_is_what_the_code_paints(theme):
    committed = (_MOD / f"pictures/clearing-{theme}.png").read_bytes()
    same = _unpacked(committed) == _unpacked(clearing_scenery.paint(theme))  # a bare name: a diff of it takes minutes

    assert same, _REDRAW


@pytest.mark.parametrize("theme", ["dark", "light"])
def test_the_committed_places_are_what_the_code_paints(theme):
    committed = (_MOD / f"pictures/places-{theme}.png").read_bytes()
    same = _unpacked(committed) == _unpacked(clearing_places.landscape(theme))

    assert same, _REDRAW


def test_the_mod_knows_the_places_that_are_painted_and_has_a_light_for_each():
    assert (_MOD / "core/spots.js").read_text(encoding="utf-8") == clearing_places.table(), _REDRAW
    for name in clearing_places.PLACES:
        committed = (_MOD / f"pictures/light-{name}.png").read_bytes()
        same = _unpacked(committed) == _unpacked(clearing_places.light(name))
        assert same, f"{name}: {_REDRAW}"


@pytest.mark.parametrize("heap", range(len(clearing_places.LEAVES)))
def test_the_committed_leaves_are_what_the_code_draws(heap):
    for turn in range(clearing_places.TURNS):
        committed = (_MOD / f"pictures/leaves-{heap}-{turn}.png").read_bytes()
        same = _unpacked(committed) == _unpacked(clearing_places.leaves(heap, turn))
        assert same, _REDRAW


def test_every_letter_the_table_and_the_spirits_name_is_in_the_font():
    letters = set(TTFont(BytesIO((herdr._REPO_ROOT / herdr._CLEARING_FONT).read_bytes())).getBestCmap() or {})
    table = (_MOD / "core/sprites.js").read_text(encoding="utf-8")
    sprites = cast(list[tuple[str, str]], re.findall(r"\[(0x[0-9a-f]+), (\d+), \d+, \d+\]", table))
    first = int(cast(re.Match[str], re.search(r"SPIRITS = (0x[0-9a-f]+)", table))[1], 16)
    small = set(TTFont(herdr._REPO_ROOT / herdr._CREATURE_FONT).getBestCmap() or {})
    unasked = {ord(creature_font.NEEDED_ON_LINUX)}

    named = {int(start, 16) + i for start, count in sprites for i in range(int(count))}
    assert named | {point - 0xE000 + first for point in small - unasked} == letters - unasked


def test_the_mod_asks_for_the_small_spirits_by_the_name_their_font_has():
    assert f'"{creature_font.FAMILY}"' in (_MOD / "views/draw.js").read_text(encoding="utf-8")


def test_a_hoof_that_is_down_stays_where_it_is_while_he_moves_on():
    """He moves STRIDE / GAIT pixels a frame, so on the picture a planted hoof goes back by as much."""
    frames = clearing_sprites.every_sprite()["stag"]
    ground = [{x for x, colour in enumerate(frame[_GROUND]) if colour is not None} for frame in frames]
    step = clearing_sprites.STRIDE / clearing_sprites.GAIT

    for frame, hoof in clearing_sprites.landings():
        nxt = ground[(frame + 1) % len(ground)]
        assert any(abs(x - (hoof - step)) <= 2 for x in nxt), f"the hoof set down in frame {frame} slides"


def test_a_patch_of_flowers_only_grows():
    for kind in range(clearing_sprites.PATCHES):
        filled = [sum(pixel is not None for row in grid for pixel in row) for grid in clearing_sprites.patch(kind)]
        assert filled == sorted(filled), f"kind {kind}: {filled}"
        assert len(filled) == clearing_sprites.GROWTH
        assert filled[0] < filled[-1] / 3, f"kind {kind}: {filled}"


def test_the_layout_has_the_hidden_scene_and_a_gate_that_takes_no_room():
    text = (herdr._REPO_ROOT / "config/herdr-app/layouts/estro.json").read_text(encoding="utf-8")
    layout = cast(dict[str, object], json.loads(text))
    rows: dict[str, list[dict[str, object]]] = {}

    def walk(node: dict[str, object]) -> None:
        children = cast(list[dict[str, object]], node.get("children", []))
        rows[str(node["id"])] = children
        for child in children:
            walk(child)

    walk(layout)
    body = {str(block["id"]): block for block in rows["work-body"]}
    gate = next(block for block in rows["tabs-row"] if block["id"] == "clearing-gate")

    assert "main" in body
    assert body["clearing"]["hidden"] is True
    assert body["clearing"]["content"] == {"mod": "tsukimori-clearing"}
    assert gate["content"] == {"mod": "tsukimori-clearing", "props": {"gate": True}}
    assert gate["size"] == {"px": 0}
    assert rows["tabs-row"][-1]["id"] == "tabs"  # it draws the window's buttons, which belong in the corner
