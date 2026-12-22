// The stag's walk: where he is at each tick, and what has grown where his hooves landed. Everything follows
// from the tick, so his body, his legs and the flowers can never drift apart: he moves exactly one stride
// in the frames of one stride, and a hoof that is down stays where it is.

import { GAIT, GROWTH, LANDINGS, SPRITES, STRIDE } from "./sprites.js";

/** @typedef {{ x: number, y: number, kind: number, born: number, full: number }} Patch flowers, by their middle and their foot; `full` is the step they grow to */
/** @typedef {{ from: number, y: number, right: boolean, steps: number, rest: number, patches: Patch[] }} Walk */

export const TICK_MS = 150;
/** How long he stands still halfway, his antlers alight. */
export const REST = 30;
const GROW = 3; // ticks for each step a patch grows
const APART = 13; // pixels between two patches of a row, at least
const LAST = 420; // ticks the flowers stay after he has gone
// The kinds of patch, as tasks/clearing_sprites.py has them: full bunches, loose ones, a few low flowers.
const [BUNCHES, LOOSE, KINDS] = [4, 7, 10];
const WIDTH = SPRITES.stag[2];

/** A number from 0 up to 1 that is always the same for the same `n`. @param {number} n */
function chance(n) {
  const mixed = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) ^ Math.imul(n + 0x9e37, 0x297a2d39);
  return ((mixed ^ (mixed >>> 13)) >>> 0) / 2 ** 32;
}

/**
 * @param {number} left the edges he comes from and goes to
 * @param {number} right
 * @param {number} y where his hooves land
 * @param {boolean} goesRight
 * @param {number} [middle] where he rests
 * @returns {Walk}
 */
export function plan(left, right, y, goesRight, middle = (left + right) / 2) {
  const steps = Math.ceil((right - left + WIDTH) / (STRIDE / GAIT));
  /** @type {Walk} */
  const walk = { from: goesRight ? left - WIDTH : right, y, right: goesRight, steps, rest: 0, patches: [] };
  const toMiddle = goesRight ? middle - WIDTH / 2 - walk.from : walk.from - (middle - WIDTH / 2);
  // He stops between two strides, with his hooves as they stand.
  walk.rest = Math.round(toMiddle / STRIDE) * GAIT;
  /** @type {number[]} */
  const last = [-1000, -1000]; // the far hooves' row and the near ones'
  for (let step = 0; step < steps; step++) {
    LANDINGS.forEach(([frame, at], hoof) => {
      if (step % GAIT !== frame) return;
      const row = hoof < 2 ? 1 : 0;
      const x = reached(walk, step) + (goesRight ? at : WIDTH - 1 - at);
      const n = step * 8 + hoof * 2 + (goesRight ? 1 : 0);
      if (Math.abs(x - (last[row] ?? 0)) < APART + 9 * chance(n)) return;
      last[row] = x;
      const born = step + (step >= walk.rest ? REST : 0);
      // Wild growth, not a hedge: bunches and loose flowers under his hooves, some of them small, and
      // now and then a few that spring up away from the track a little later.
      const high = chance(n + 101) < 0.45;
      walk.patches.push({
        x,
        y: y + (row === 0 ? -4 : 5) + Math.round(6 * chance(n + 211) - 3),
        kind: high ? Math.floor(BUNCHES * chance(n + 307)) : BUNCHES + Math.floor((LOOSE - BUNCHES) * chance(n + 307)),
        born,
        full: chance(n + 401) < 0.25 ? GROWTH - 3 : GROWTH - 1,
      });
      if (chance(n + 503) < 0.6)
        walk.patches.push({
          x: x + Math.round(24 * chance(n + 601) - 12),
          y: y + (row === 0 ? -1 : 1) * Math.round(12 + 11 * chance(n + 701)),
          kind: LOOSE + Math.floor((KINDS - LOOSE) * chance(n + 809)),
          born: born + 5 + Math.floor(12 * chance(n + 907)),
          full: GROWTH - 1,
        });
    });
  }
  return walk;
}

/** @param {Walk} walk @param {number} step how many steps of the gait he has made */
function reached(walk, step) {
  const far = Math.round((step * STRIDE) / GAIT);
  return walk.right ? walk.from + far : walk.from - far;
}

/**
 * @param {Walk} walk
 * @param {number} tick
 * @returns {{ x: number, frame: number, resting: boolean } | null} null once he has gone
 */
export function stagAt(walk, tick) {
  const resting = tick >= walk.rest && tick < walk.rest + REST;
  const step = tick < walk.rest ? tick : resting ? walk.rest : tick - REST;
  if (step >= walk.steps) return null;
  return { x: reached(walk, step), frame: step % GAIT, resting };
}

/**
 * How far a patch has grown: -1 while there is nothing, up to its `full`, and back to nothing
 * long after he has gone, the first ones first.
 * @param {Walk} walk
 * @param {Patch} patch
 * @param {number} tick
 */
export function grown(walk, patch, tick) {
  const up = Math.floor((tick - patch.born) / GROW);
  const left = Math.floor((patch.born + walk.steps * 0.5 + LAST - tick) / GROW);
  return Math.max(-1, Math.min(patch.full, up, left));
}

/** @param {Walk} walk @param {number} tick whether nothing of the walk is left */
export function isOver(walk, tick) {
  return stagAt(walk, tick) === null && walk.patches.every((patch) => grown(walk, patch, tick) < 0);
}

/** @param {Walk} walk @param {number} tick whether anything changes in the next ticks, so the view can sleep */
export function isStill(walk, tick) {
  if (stagAt(walk, tick) !== null) return false;
  return walk.patches.every((patch) => {
    const now = grown(walk, patch, tick);
    return now === patch.full || (now < 0 && tick > patch.born);
  });
}
