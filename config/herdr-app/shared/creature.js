// An agent's state as a forest spirit, in place of Herdr's spinner, ring and dot. One source,
// deployed into each mod that draws agent states (tasks/herdr.py).
//
// The pictures are letters of the "Tsukimori Spirits 10" colour font (tasks/creature_font.py), one per
// appearance, creature, state and frame, and `.frames` cycles them natively: no timer, no
// re-render. The code points here and there have to agree (tests/unit/test_herdr_creatures.py).
import { div } from "gpui-kit";
import { settings, shared } from "herdr";

const FAMILY = "Tsukimori Spirits 10";
// In the order of the font: fox, fawn, bird, snail, hedgehog, mushroom, frog, sprout, owl, moth, hare,
// squirrel, badger, boar, lynx, bear.
const CREATURES = 16;
// What an agent costs, as four steps, each with creatures of its own, larger as it costs more. The snail is for an agent whose
// model is not known.
const CASTS = {
  small: [7, 5], // sprout, mushroom
  medium: [4, 6, 2, 9, 10, 11], // hedgehog, frog, bird, moth, hare, squirrel
  high: [0, 1, 12, 13], // fox, fawn, badger, boar
  toughest: [8, 14, 15], // owl, lynx, bear
  unknown: [3], // snail
};
const STATES = ["working", "blocked", "done", "idle"];
// The glyph is 15 art pixels square, 13 of creature and one of room all round. 30 px on an unscaled
// screen is a whole number of screen pixels per art pixel at 100, 150 and 200%.
const SIZE = 30;
const FRAMES = 4;

// Which frame shows at each step, and how long a step lasts. The frames are the motion
// (tasks/creature_font.py): a busy spirit circles, one that needs you paces to and fro, a finished
// one hops twice and waits, a sleeping one sends up a "z". The moth beats its wings as it goes.
const ANIMATION = {
  working: { ms: 160, steps: "0123" },
  blocked: { ms: 130, steps: "00112233" },
  done: { ms: 150, steps: "012300000000000000000000" },
  idle: { ms: 550, steps: "0123" },
};

/** @param {string} text */
function hash(text) {
  let n = 2166136261;
  for (const c of String(text)) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return n >>> 0;
}

// Spreads every input bit over the result. Without it the low bits, which pick the creature, depend
// only on the low bits of what went in, so a salt could give no more than 8 different casts and
// every eighth one would change nothing.
/** @param {number} n */
function mix(n) {
  n = Math.imul(n ^ (n >>> 16), 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
  return (n ^ (n >>> 16)) >>> 0;
}

/** @type {Record<string, keyof typeof CASTS>} the step above, for a model that is told to try hard */
const HARDER = { medium: "high", high: "toughest" };

/**
 * The step a model and effort belong to: haiku, sonnet, opus and opus on xhigh are the four, and any other
 * choice goes to the one nearest in price. For a model that is not Claude the step is published with it.
 * @param {unknown} said what herdr-sessions published for a terminal: `{ model, effort, step }`
 * @returns {keyof typeof CASTS}
 */
function stepOf(said) {
  const { model, effort, step } = /** @type {{ model?: unknown, effort?: unknown, step?: unknown }} */ (said ?? {});
  const name = String(model ?? "");
  const hard = effort === "xhigh" || effort === "max";
  if (name.includes("haiku")) return "small";
  if (name.includes("sonnet")) return hard ? "high" : "medium";
  if (name.includes("opus")) return hard ? "toughest" : "high";
  if (name.includes("fable")) return "toughest";
  if (typeof step !== "string" || !Object.hasOwn(CASTS, step)) return "unknown";
  const known = /** @type {keyof typeof CASTS} */ (step);
  return (hard ? HARDER[known] : undefined) ?? known;
}

// The spirit for `who` (an agent's address, so it keeps the same one everywhere it shows) in
// `status`, or null for a status that has none. What it runs on decides which creatures it can be, and
// the seed which of them it is: shaking the seed spirit in the sidebar forest changes the salt, and with
// it everyone's creature. Without herdr-sessions nothing says what an agent runs on, and it can be any.
/**
 * @param {string} who
 * @param {string} status working, blocked, done or idle
 * @param {unknown} [runs] `{ model, effort }` of what is not in a terminal of its own: a subagent
 * @returns {{ letters: number[], ms: number } | null} its letters in turn, counted from the font's first, and how long each shows
 */
export function spirit(who, status, runs) {
  const state = STATES.indexOf(status);
  if (state < 0) return null;
  const salt = shared("tsukimori.spirit-salt");
  const seed = salt ? mix(hash(`${salt}:${who}`)) : hash(who);
  const models = shared("tsukimori.agent-models");
  const said = runs ?? /** @type {Record<string, unknown> | undefined} */ (models)?.[who];
  const cast = models || runs ? CASTS[stepOf(said)] : null;
  const picked = cast === null ? seed % CREATURES : (cast[seed % cast.length] ?? 0);
  const appearance = settings().dark ? 0 : 0x100;
  const first = appearance + (picked * STATES.length + state) * FRAMES;
  // Each starts at its own step, so a list of them doesn't move as one.
  const { ms, steps } = ANIMATION[/** @type {keyof typeof ANIMATION} */ (status)];
  const start = (seed >>> 8) % steps.length;
  return { letters: [...steps.slice(start), ...steps.slice(0, start)].map((frame) => first + Number(frame)), ms };
}

/**
 * The same, drawn as a row of a list has it.
 * @param {string} who
 * @param {string} status
 * @param {unknown} [runs]
 */
export function creature(who, status, runs) {
  const shows = spirit(who, status, runs);
  if (shows === null) return null;
  const size = SIZE / settings().zoom;
  return (
    div()
      .flex_none()
      .size(size)
      // The room the glyph keeps to move in does not push its neighbours apart.
      .my(-size / 15)
      // Lifted a pixel of art so it is level with the row's text, and two for a sleeper, whose weight sits
      // at the foot of its box and looked low (measured against the rows, 2026-12-20).
      .relative()
      .top((-size / 15) * (status === "idle" ? 2 : 1))
      .font_family(FAMILY)
      .text_size(size)
      .line_height(`${size}px`) // a bare number is taken as a multiple of the text size
      .frames(
        shows.letters.map((letter) => String.fromCharCode(0xe000 + letter)),
        shows.ms,
      )
  );
}
