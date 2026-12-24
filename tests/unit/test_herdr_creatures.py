"""Agent states as forest spirits: the pixel maps, the colour font built from them and
config/herdr-app/shared/creature.js, which picks letters from that font. The last runs under node,
skipped where node is absent.
"""

# fontTools ships no type stubs, and its tables are Any.
# pyright: reportMissingTypeStubs=false, reportAny=false

import itertools
import json
import shutil
import subprocess
from io import BytesIO
from typing import cast

import pytest
from fontTools.ttLib import TTFont

from tasks import creature_font, herdr

_MAPS = (herdr._REPO_ROOT / herdr._CREATURE_MAPS).read_text(encoding="utf-8")
_FONT = herdr._REPO_ROOT / herdr._CREATURE_FONT

# Stands in for gpui-kit and herdr: an element records each call made on it.
_STUBS = """
export function div() {
  const calls = {};
  const element = new Proxy(calls, {
    get: (_, name) => name === "calls" ? calls : (...args) => { calls[name] = args; return element; },
  });
  return element;
}
export let dark = true;
export const settings = () => ({ zoom: 1.2, dark });
export const appearance = (value) => { dark = value; };
export const store = new Map();
export const shared = (key) => store.get(key);
"""


def test_the_committed_font_is_what_the_maps_build():
    assert _FONT.read_bytes() == creature_font.build(_MAPS), "run `inv herdr.render-creatures`"


@pytest.mark.parametrize("name", [herdr._CREATURE_FONT, herdr._CLEARING_FONT])
def test_a_font_has_what_herdr_drops_it_without_on_linux(name):
    """Dropped, it leaves boxes in the sidebar and other fonts' symbols in the forest, and no error."""
    font = TTFont(BytesIO((herdr._REPO_ROOT / name).read_bytes()))

    assert font["name"].getDebugName(6)  # the PostScript name
    assert (font.getBestCmap() or {}).get(ord("m")) not in (None, ".notdef")


@pytest.mark.parametrize("name", [herdr._CREATURE_FONT, herdr._CLEARING_FONT])
def test_every_letter_is_coloured_for_linux_and_for_windows(name):
    """Herdr reads version 1 of the colour table on Linux and version 0 on Windows, from the same font."""
    font = TTFont(BytesIO((herdr._REPO_ROOT / name).read_bytes()))
    table = font["COLR"].table
    letters = {glyph for point, glyph in (font.getBestCmap() or {}).items() if point != ord("m")}

    assert {record.BaseGlyph for record in table.BaseGlyphList.BaseGlyphPaintRecord} == letters
    assert {record.BaseGlyph for record in table.BaseGlyphRecordArray.BaseGlyphRecord} == letters


def test_each_letter_states_the_left_bearing_its_outline_starts_at():
    """A renderer slides an outline to its stated bearing, so a 0 over an outline that starts a pixel in
    pulls the letter left, and a frame that moved sideways is put back where it was."""
    font = TTFont(BytesIO(_FONT.read_bytes()))
    outlines, metrics = font["glyf"], font["hmtx"]

    for name in font.getGlyphOrder():
        assert metrics[name][1] == getattr(outlines[name], "xMin", 0), name


def _filled(canvas):
    return {(x, y) for y, row in enumerate(canvas) for x, char in enumerate(row) if char != "."}


def test_every_state_of_every_creature_moves_in_its_own_way():
    poses = creature_font.parse(_MAPS)

    for creature in creature_font.creatures(poses):
        for state in creature_font.STATES:
            drawn = creature_font.frames(poses, creature, state)
            assert len(drawn) == creature_font.FRAMES
            assert len({tuple(frame) for frame in drawn}) > 1, f"{creature} {state} does not move"


def _width(canvas):
    columns = [x for x, _y in _filled(canvas)]
    return max(columns) - min(columns) + 1


def test_the_moth_beats_its_wings_while_it_works_and_while_it_waits_for_you():
    """Seen from above it is its own mirror image, so turning about shows nothing and the wings must."""
    poses = creature_font.parse(_MAPS)

    wide, half, folded, back = (_width(frame) for frame in creature_font.frames(poses, "moth", "working"))
    assert wide > half == back > folded

    wide, half, *_ = (_width(frame) for frame in creature_font.frames(poses, "moth", "blocked"))
    assert wide > half


def test_the_frog_leaps_at_the_top_of_its_circle_and_lands_at_the_foot():
    frames = creature_font.frames(creature_font.parse(_MAPS), "frog", "working")

    top = [min(y for _x, y in _filled(frame)) for frame in frames]
    foot = [max(y for _x, y in _filled(frame)) for frame in frames]
    assert top[0] < top[1] == top[3] < top[2]
    assert foot[0] < foot[1] == foot[3] < foot[2]
    # Clear of the canvas's first row, which reaches into the row above it in the sidebar.
    assert top[0] > 0


def test_four_maps_are_played_in_turn():
    """The owl's eyes go all the way round, where there and back would swing them to one side only."""
    frames = creature_font.frames(creature_font.parse(_MAPS), "owl", "working")

    light = [next((row.index("W"), y) for y, row in enumerate(frame) if "W" in row) for frame in frames]
    # Within the face, so without the circle the whole moves in.
    up, right, down, left = (
        (x - dx, y - dy) for (x, y), (dx, dy, _) in zip(light, creature_font._MOTION["working"], strict=True)
    )
    assert left[0] < up[0] == down[0] < right[0]
    assert up[1] < right[1] == left[1] < down[1]


def test_a_sleeper_breathes_once_while_its_z_rises():
    """Each of its two maps is held for two frames: at a frame each it would pant."""
    poses = creature_font.parse(_MAPS)

    for creature in creature_font.creatures(poses):
        # Without the z's, which rise at the right of the first seven rows.
        out, out_still, breathed, breathed_still = (
            [row[:9] if y < 7 else row for y, row in enumerate(frame)]
            for frame in creature_font.frames(poses, creature, "idle")
        )
        assert out == out_still, creature
        assert breathed == breathed_still != out, creature


def test_every_creature_that_is_awake_has_eyes_with_a_light_in_them():
    poses = creature_font.parse(_MAPS)

    for creature in creature_font.creatures(poses):
        pixels = "".join(poses[f"{creature} blocked"])
        assert "D" in pixels, creature
        assert "W" in pixels, creature


def test_a_blocked_creature_that_cannot_show_it_turns_about_is_refused():
    poses = creature_font.parse(_MAPS)
    del poses["moth blocked 2"]
    poses["moth blocked"] = [row.replace("H", "B") for row in poses["moth blocked"]]

    with pytest.raises(ValueError, match="turning about would not show"):
        _ = creature_font.frames(poses, "moth", "blocked")


def test_a_font_has_one_number_wherever_it_is_named():
    """An old number would show missing letters, or the last font until Herdr restarts."""
    animals = (herdr._REPO_ROOT / "config/herdr-app/mods/tsukimori-forest/animals.js").read_text(encoding="utf-8")

    assert _FONT.stem == creature_font.FAMILY.lower().replace(" ", "-")
    assert f'.font_family("{creature_font.FAMILY}")' in animals


def test_more_creatures_than_there_are_letters_for_are_refused():
    """A seventeenth would be drawn with the letters of the first in the next appearance."""
    one_more = _MAPS + "".join(f"\n== newt {state}\n" + "BBBBBBB......\n" * 13 for state in creature_font.STATES)

    with pytest.raises(ValueError, match="more creatures"):
        _ = creature_font.build(one_more)


def test_no_two_creatures_have_nearly_the_same_outline():
    """What tells them apart at a glance: the pixels one fills and the other doesn't."""
    poses = creature_font.parse(_MAPS)
    names = creature_font.creatures(poses)

    for state in creature_font.STATES:
        outlines = {name: _filled(creature_font.frames(poses, name, state)[0]) for name in names}
        for one, other in itertools.combinations(names, 2):
            assert len(outlines[one] ^ outlines[other]) >= 20, f"{one} and {other} {state}"


def _letters_the_forest_asks_for(tmp_path) -> set[int]:
    """The code points the forest's animals draw, at every mood, for every animal, in both looks."""
    source = (herdr._REPO_ROOT / "config/herdr-app/mods/tsukimori-forest/animals.js").read_text(encoding="utf-8")
    for module in ('"gpui-kit"', '"herdr"'):
        source = source.replace(f"from {module};", 'from "./stubs.mjs";')
    (tmp_path / "animals.mjs").write_text(source, encoding="utf-8")
    (tmp_path / "stubs.mjs").write_text(_STUBS, encoding="utf-8")
    script = """
      import { animal, MOODS, NAMES } from "./animals.mjs";
      const letters = new Set();
      for (const dark of [true, false])
        for (let who = 0; who < NAMES.length; who++)
          for (let mood = 0; mood < MOODS.length; mood++)
            for (const letter of animal(who, mood, dark).calls.frames[0]) letters.add(letter.codePointAt(0));
      console.log(JSON.stringify([...letters]));
    """
    out = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    ).stdout
    return set(cast(list[int], json.loads(out)))


@pytest.mark.skipif(shutil.which("node") is None, reason="needs node")
def test_the_mods_ask_for_exactly_the_letters_the_font_has(tmp_path):
    source = (herdr._REPO_ROOT / herdr._CREATURE_JS).read_text(encoding="utf-8")
    for module in ('"gpui-kit"', '"herdr"'):
        source = source.replace(f"from {module};", 'from "./stubs.mjs";')
    (tmp_path / "creature.mjs").write_text(source, encoding="utf-8")
    (tmp_path / "stubs.mjs").write_text(_STUBS, encoding="utf-8")
    script = """
      import { creature } from "./creature.mjs";
      import { appearance } from "./stubs.mjs";
      const letters = new Set(), families = new Set();
      for (const dark of [true, false]) {
        appearance(dark);
        for (const status of ["working", "blocked", "done", "idle"])
          for (let i = 0; i < 400; i++) {
            const { calls } = creature(`t${i}`, status);
            families.add(calls.font_family[0]);
            for (const letter of calls.frames[0]) letters.add(letter.codePointAt(0));
          }
      }
      console.log(JSON.stringify({ letters: [...letters], families: [...families], none: creature("t1", "unknown") }));
    """
    out = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    ).stdout
    asked = cast(dict[str, object], json.loads(out))
    font = TTFont(BytesIO(_FONT.read_bytes()))
    forest = _letters_the_forest_asks_for(tmp_path)

    unasked = {ord(creature_font.NEEDED_ON_LINUX)}
    assert set(cast(list[int], asked["letters"])) | forest == set(font.getBestCmap() or {}) - unasked
    assert forest.isdisjoint(cast(list[int], asked["letters"]))
    assert asked["families"] == [font["name"].getDebugName(1)]
    assert asked["none"] is None


@pytest.mark.skipif(shutil.which("node") is None, reason="needs node")
def test_each_shake_of_the_seed_spirit_deals_the_creatures_anew(tmp_path):
    source = (herdr._REPO_ROOT / herdr._CREATURE_JS).read_text(encoding="utf-8")
    for module in ('"gpui-kit"', '"herdr"'):
        source = source.replace(f"from {module};", 'from "./stubs.mjs";')
    (tmp_path / "creature.mjs").write_text(source, encoding="utf-8")
    (tmp_path / "stubs.mjs").write_text(_STUBS, encoding="utf-8")
    script = """
      import { creature } from "./creature.mjs";
      import { store } from "./stubs.mjs";
      // Each agent's creature, as the run of letters its animation starts from.
      const cast = () => Array.from({ length: 12 }, (_, i) => {
        const first = Math.min(...creature(`t${i}`, "idle").calls.frames[0].map((c) => c.codePointAt(0)));
        return Math.floor((first - 0xe000) / 16);
      });
      const casts = [cast()];
      for (let n = 0; n < 200; n++) {
        store.set("tsukimori.spirit-salt", (1797767000000 + n * 997).toString(36));
        casts.push(cast());
      }
      console.log(JSON.stringify(casts));
    """
    out = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    ).stdout
    casts = cast(list[list[int]], json.loads(out))

    assert len({tuple(each) for each in casts}) == len(casts)
    assert {creature for each in casts for creature in each} == set(range(16))


@pytest.mark.skipif(shutil.which("node") is None, reason="needs node")
def test_what_an_agent_runs_on_decides_which_creatures_it_can_be(tmp_path):
    source = (herdr._REPO_ROOT / herdr._CREATURE_JS).read_text(encoding="utf-8")
    for module in ('"gpui-kit"', '"herdr"'):
        source = source.replace(f"from {module};", 'from "./stubs.mjs";')
    (tmp_path / "creature.mjs").write_text(source, encoding="utf-8")
    (tmp_path / "stubs.mjs").write_text(_STUBS, encoding="utf-8")
    script = """
      import { creature } from "./creature.mjs";
      import { store } from "./stubs.mjs";
      const picked = () => {
        const first = Math.min(...creature("t1", "idle").calls.frames[0].map((c) => c.codePointAt(0)));
        return Math.floor((first - 0xe000) / 16);
      };
      const dealt = (models) => {
        store.set("tsukimori.agent-models", models);
        const seen = new Set();
        for (let n = 0; n < 200; n++) {
          store.set("tsukimori.spirit-salt", n.toString(36));
          seen.add(picked());
        }
        return [...seen].sort();
      };
      const on = (model, effort, step) => dealt({ t1: { model, effort, step } });
      const subagent = (runs) => {
        store.set("tsukimori.agent-models", { t1: { model: "claude-opus-5-6", effort: "xhigh" } });
        const first = Math.min(...creature("a1", "idle", runs).calls.frames[0].map((c) => c.codePointAt(0)));
        return [Math.floor((first - 0xe000) / 16)];
      };
      console.log(JSON.stringify({
        "haiku medium": on("claude-haiku-5-5", "medium"),
        "sonnet medium": on("claude-sonnet-5-6", "medium"),
        "sonnet high": on("claude-sonnet-5-5", "high"),
        "sonnet xhigh": on("claude-sonnet-5-6", "xhigh"),
        "opus medium": on("claude-opus-5-6", "medium"),
        "opus high": on("claude-opus-5-6", "high"),
        "opus xhigh": on("claude-opus-5-6", "xhigh"),
        "fable low": on("claude-fable-5-2", "low"),
        "another": on("gpt-9-nova", "medium", null),
        "another with a price": on("gpt-6-sol", "medium", "medium"),
        "another with a price, xhigh": on("gpt-6-sol", "xhigh", "medium"),
        "a cheap one, xhigh": on("gpt-6-luna", "xhigh", "small"),
        "a step there is not": on("gpt-6-sol", "medium", "toString"),
        "a haiku subagent": subagent({ model: "haiku", effort: null }),
        "not known": dealt({}),
        "no herdr-sessions": dealt(undefined),
      }));
    """
    out = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    ).stdout
    names = creature_font.creatures(creature_font.parse(_MAPS))
    dealt = {what: {names[n] for n in numbers} for what, numbers in cast(dict[str, list[int]], json.loads(out)).items()}

    assert dealt.pop("a haiku subagent") < {"sprout", "mushroom"}
    small, medium = {"sprout", "mushroom"}, {"hedgehog", "frog", "bird", "moth", "hare", "squirrel"}
    high, toughest = {"fox", "fawn", "badger", "boar"}, {"owl", "lynx", "bear"}
    assert dealt == {
        "haiku medium": small,
        "sonnet medium": medium,
        "sonnet high": medium,
        "sonnet xhigh": high,
        "opus medium": high,
        "opus high": high,
        "opus xhigh": toughest,
        "fable low": toughest,
        "another": {"snail"},
        "another with a price": medium,
        "another with a price, xhigh": high,
        "a cheap one, xhigh": small,
        "a step there is not": {"snail"},
        "not known": {"snail"},
        "no herdr-sessions": set(names),
    }


def test_every_mod_that_imports_the_spirits_gets_the_module():
    importing = {
        mod.name
        for mod in herdr._OWN_MODS_DIR.iterdir()
        if any('from "./creature.js"' in view.read_text(encoding="utf-8") for view in (mod / "views").glob("*.js"))
    }
    deployed = {m.path.parent.parent.name for m in herdr.managed_files() if m.path.name == "creature.js"}

    assert importing == set(herdr._CREATURE_MODS)
    assert deployed == importing
