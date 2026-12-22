// The festival's pictures. Who does what in which second is in core/festival.js.

import { FIRE, night, STAG_Y } from "../core/festival.js";
import { GARLAND, SPRITES } from "../core/sprites.js";

/** @import { Actor } from "../core/festival.js" */
/** @import { Brush, Element } from "./draw.js" */

const CORD = { x: 415, foot: 126 };
/** @type {readonly (readonly [number, number, 0 | 1 | 2 | 3 | 4])[]} */
const SKIES = [
  [300, 118, 0],
  [430, 92, 1],
  [376, 140, 2],
  [250, 132, 3],
  [610, 150, 4],
];
const BURST = 8; // frames of a firework, and the dark after it
const DARK = 12;
const STATES = ["working", "blocked", "done", "idle"];
// Frames in turn, as creature.js plays them, all on the scene's beat.
const TURNS = {
  working: [0, 1, 2, 3],
  blocked: [0, 0, 1, 1, 2, 2, 3, 3],
  done: [0, 1, 2, 3, 0, 0, 0, 0],
  idle: [0, 1, 2, 3],
};

/** @template T @param {readonly T[]} list @param {number} by */
const turned = (list, by) => [...list.slice(by % list.length), ...list.slice(0, by % list.length)];

/**
 * @param {number} second
 * @param {number} half how far the scene shows to each side of its middle
 * @param {Brush} paint
 * @param {boolean} dark
 * @returns {{ behind: Element[], before: Element[] }} what the stag passes before, and what he passes behind
 */
export function festival(second, half, paint, dark) {
  const { act, actors, props, lanterns, fire, fireworks } = night(second, half);
  const left = CORD.x - SPRITES.garland[2] / 2;
  const top = CORD.foot - SPRITES.garland[3];
  const sky = [
    paint.sprite("garland", "garland", CORD.x, CORD.foot),
    ...GARLAND.slice(0, lanterns).map(([x, y], i) => {
      const kind = /** @type {0 | 1 | 2 | 3} */ (i % 4);
      return paint.sprite(`lantern-${i}`, `lantern-${kind}`, left + x, top + y + 16, { ms: 450 });
    }),
    ...(fireworks ? SKIES : []).map(([x, y, kind]) => {
      const turns = [...Array(BURST).keys(), ...Array(DARK).fill(-1)];
      return paint.sprite(`firework-${kind}`, `firework-${kind}`, x, y, { ms: 150, order: turned(turns, kind * 7) });
    }),
  ];
  // In the ring they never stop walking; to their places they stroll.
  const glide = /** @type {const} */ ({ duration: act === "dance" ? 1000 : 1800, easing: "linear" });
  /** @param {Actor} actor */
  const creature = ({ name, index, x, y, state }) => {
    // The letters of a creature in its own colours, not in those of a state (tasks/creature_font.py).
    const first = (dark ? 0x200 : 0x300) + (index * 4 + STATES.indexOf(state)) * 4;
    const letters = turned(TURNS[state], index * 3).map((turn) => first + turn);
    return paint
      .spirit(`actor-${name}`, x, y, letters, state === "idle" ? 600 : 150)
      .transition("left", glide)
      .transition("top", glide);
  };
  const ground = [
    ...props.map(({ name, x, y }) => {
      const moves = act === "prepare" || name === "stone-lantern";
      return { y: y - 1, el: paint.sprite(`prop-${name}`, name, x, y, { ms: moves ? 450 : 0 }) };
    }),
    ...(fire ? [{ y: FIRE.y, el: paint.sprite("fire", "fire", FIRE.x, FIRE.y, { ms: 150 }) }] : []),
    ...actors.map((actor) => ({ y: actor.y, el: creature(actor) })),
  ];
  const inDepth = ground.toSorted((a, b) => a.y - b.y);
  return {
    behind: [...sky, ...inDepth.filter(({ y }) => y < STAG_Y).map(({ el }) => el)],
    before: inDepth.filter(({ y }) => y >= STAG_Y).map(({ el }) => el),
  };
}
