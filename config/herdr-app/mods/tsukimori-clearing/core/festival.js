// The programme of the moon festival: every creature, and a reason for each of its four animations. They
// prepare (at work), a first firework startles them (what "needs you" looks like), the stag walks past and
// they cheer him (done), they dance round the fire, and they fall asleep under the moon (idle). Then the
// night starts again. Pure: the second of the night in, who is where out.

/** @typedef {"working" | "blocked" | "done" | "idle"} Status */
/** @typedef {{ name: string, index: number, x: number, y: number, state: Status }} Actor `y` is where its feet are */
/** @typedef {"prepare" | "startle" | "stag" | "dance" | "sleep"} Act */

/** Where each one is while they prepare, in the order of the font, and what it is at. */
const STATIONS = /** @type {const} */ ([
  ["fox", 262, 402], // carries lanterns with the fawn
  ["fawn", 230, 374],
  ["bird", 640, 95], // on a bough of the right tree
  ["snail", 538, 440], // on its way to the feast
  ["hedgehog", 196, 416], // rummages for mushrooms
  ["mushroom", 164, 392],
  ["frog", 482, 294], // on a lily pad
  ["sprout", 300, 438],
  ["owl", 190, 110], // on a bough of the left tree
  ["moth", 512, 364], // round a stone lantern
  ["hare", 330, 388], // pounds the rice
  ["squirrel", 486, 392], // stacks the dumplings
  ["badger", 432, 366], // digs the fire pit
  ["boar", 562, 372], // roots for truffles
  ["lynx", 616, 418], // chases fireflies
  ["bear", 378, 392], // turns the rice for the hare
]);

/** The fire they dance round, by its foot. */
export const FIRE = { x: 404, y: 396 };
/** Where the stag treads, behind the feast and before the pond. */
export const STAG_Y = 344;
// Things they work with, by sprite.
const PROPS = /** @type {const} */ ([
  ["mortar", 354, 392],
  ["dumplings", 464, 392],
  ["lily", 482, 300],
  ["stone-lantern", 538, 362],
]);

const ACTS = /** @type {const} */ ([
  ["prepare", 26],
  ["startle", 5],
  ["stag", 50],
  ["dance", 32],
  ["sleep", 20],
]);

/** How long a night lasts, in seconds. */
export const NIGHT = ACTS.reduce((sum, [, seconds]) => sum + seconds, 0);
const LANTERNS = 10;
const ALOFT = new Set(["owl", "bird"]); // on their boughs all night
const FIXED = new Set(["owl", "bird", "frog", "lily"]); // whose place is a thing of the landscape
const REACH = 262; // pixels from the middle to the outermost station, its creature included

/**
 * @param {number} second since the festival began
 * @returns {{ act: Act, into: number, left: number }} the act, how far into it, and what is left of it
 */
export function actAt(second) {
  let into = ((second % NIGHT) + NIGHT) % NIGHT;
  for (const [act, seconds] of ACTS) {
    if (into < seconds) return { act, into, left: seconds - into };
    into -= seconds;
  }
  return { act: "sleep", into: 0, left: 0 };
}

/**
 * @param {Act} act
 * @param {number} into
 * @param {number} i
 * @returns {Status}
 */
function stateIn(act, into, i) {
  if (act === "startle") return "blocked";
  // They cheer him in waves, and go on with their work between.
  if (act === "stag") return Math.floor(into / 5 + i / 3) % 3 === 0 ? "working" : "done";
  if (act === "dance") return Math.floor(into / 4 + i / 2) % 2 === 0 ? "working" : "done";
  // They drop off one after another, and wake the same way.
  if (act === "sleep") return into * 2 > i ? "idle" : "done";
  return into * 2 > i ? "working" : "idle";
}

/** @typedef {{ name: typeof PROPS[number][0], x: number, y: number }} Prop */

/**
 * @param {number} second
 * @param {number} [half] how far the scene shows to each side of its middle; in a narrow one they move closer
 * @returns {{ act: Act, actors: Actor[], props: Prop[], lanterns: number, fire: boolean, fireworks: boolean }} the
 *   actors with the furthest first, and how many lanterns are lit
 */
export function night(second, half = 400) {
  const closer = Math.min(1, half / REACH);
  /** @param {string} name @param {number} x */
  const near = (name, x) => (FIXED.has(name) ? x : Math.round(FIRE.x + (x - FIRE.x) * closer));
  const { act, into, left } = actAt(second);
  const dancers = STATIONS.filter(([name]) => !ALOFT.has(name));
  const actors = STATIONS.map(([name, x, y], index) => {
    const state = stateIn(act, into, index);
    const place = dancers.findIndex(([dancer]) => dancer === name);
    if (act !== "dance" || place < 0 || left <= 2) return { name, index, x: near(name, x), y, state };
    // A ring round the fire that turns once in the act, a step each second.
    const angle = 2 * Math.PI * (place / dancers.length + into / 30);
    return {
      name,
      index,
      x: Math.round(FIRE.x + 212 * closer * Math.cos(angle)),
      y: Math.round(FIRE.y + 6 + 40 * Math.sin(angle)),
      state,
    };
  });
  return {
    act,
    actors: actors.toSorted((a, b) => a.y - b.y || a.index - b.index),
    // The tools are put away for the dance; the pad and the stone lantern belong to the meadow.
    props: PROPS.filter(([name]) => act !== "dance" || name === "lily" || name === "stone-lantern").map(
      ([name, x, y]) => ({
        name,
        x: near(name, x),
        y,
      }),
    ),
    lanterns:
      act === "prepare"
        ? Math.min(LANTERNS, Math.floor(into / 2.4))
        : act === "sleep"
          ? Math.max(0, LANTERNS - Math.floor(into / 1.6))
          : LANTERNS,
    fire:
      act === "dance" ||
      act === "stag" ||
      act === "startle" ||
      (act === "prepare" && into > 18) ||
      (act === "sleep" && into < 12),
    fireworks: act === "startle" || (act === "dance" && into > 5 && left > 3),
  };
}
