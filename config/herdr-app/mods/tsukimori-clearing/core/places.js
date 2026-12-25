// Which project lives at which place of the clearing, and who sits where in it. A project keeps its place over days and
// restarts, so that it is found without reading. Pure: facts and what was remembered in, places out.

import { isRecord, LEAVES } from "./meadow.js";
import { PLACES } from "./spots.js";

/** @import { Grove, Session } from "./meadow.js" */
/** @typedef {keyof typeof PLACES} PlaceName */
/** @typedef {{ project: string, seen: number }} Tenant `seen` is when somebody was last there, in epoch milliseconds */
/** @typedef {Partial<Record<PlaceName, Tenant>>} Tenants */
/** @typedef {{ session: Session, x: number, y: number }} Seat */
/** @typedef {{ place: PlaceName, id: string, name: string, x: number, y: number, more: Session[] }} Board a project's sign; `more` found no seat */

const NAMES = /** @type {PlaceName[]} */ (Object.keys(PLACES));
const FRESH_MS = 3_600_000; // `seen` is written again once an hour, not at every look

/** @param {PlaceName} name */
const seatsOf = (name) => PLACES[name].seats.length;

/** @param {unknown} kept @returns {Tenants} what was remembered, without what is not understood */
export function readTenants(kept) {
  /** @type {Tenants} */
  const tenants = {};
  if (!isRecord(kept)) return tenants;
  for (const name of NAMES) {
    const one = kept[name];
    if (isRecord(one) && typeof one.project === "string" && typeof one.seen === "number")
      tenants[name] = { project: one.project, seen: one.seen };
  }
  return tenants;
}

/**
 * What a project is known by: its folder, which stays when a space is made anew. A second space of the same folder
 * goes by its name too.
 * @param {readonly Grove[]} all
 * @returns {Map<string, Grove>}
 */
function byProject(all) {
  /** @type {Map<string, Grove>} */
  const found = new Map();
  for (const grove of all) {
    const folder = grove.folder || grove.name;
    const project = found.has(folder) ? `${folder}\n${grove.name}` : folder;
    found.set(found.has(project) ? `${project}\n${grove.id}` : project, grove);
  }
  return found;
}

/**
 * Gives every project a place. One that has a place keeps it. A new one takes the smallest free place that is large
 * enough, then the largest free one, and only then that of the project that has been away longest.
 * @param {readonly Grove[]} all
 * @param {Tenants} before
 * @param {number} now
 * @returns {{ homes: Map<PlaceName, Grove>, tenants: Tenants, without: Grove[] }} `tenants` is `before` itself when
 *   nothing is to be remembered; `without` are the projects there is no place for
 */
export function settle(all, before, now) {
  const projects = byProject(all);
  const tenants = { ...before };
  /** @type {Map<PlaceName, Grove>} */
  const homes = new Map();
  /** @type {Grove[]} */
  const without = [];
  let changed = false;
  /** @param {PlaceName} name @param {string} project @param {Grove} grove */
  const move = (name, project, grove) => {
    homes.set(name, grove);
    const old = tenants[name];
    if (old?.project === project && now - old.seen < FRESH_MS) return;
    tenants[name] = { project, seen: now };
    changed = true;
  };
  for (const name of NAMES) {
    const project = before[name]?.project;
    const grove = project === undefined ? undefined : projects.get(project);
    if (project === undefined || grove === undefined) continue;
    move(name, project, grove);
    projects.delete(project);
  }
  for (const [project, grove] of projects) {
    const empty = NAMES.filter((name) => !homes.has(name));
    const free = empty.filter((name) => tenants[name] === undefined).toSorted((a, b) => seatsOf(a) - seatsOf(b));
    const left = empty.toSorted((a, b) => (tenants[a]?.seen ?? 0) - (tenants[b]?.seen ?? 0));
    const name = free.find((one) => seatsOf(one) >= grove.sessions.length) ?? free.at(-1) ?? left[0];
    if (name === undefined) without.push(grove);
    else move(name, project, grove);
  }
  return { homes, tenants: changed ? tenants : before, without };
}

const SPOTS = 32; // a multiple of the four steps in which a light comes and goes; each one costs a little

/** Whether something at a spot would lie on a creature, on its name or on a sign. @param {number} x @param {number} y */
const isTaken = (x, y) =>
  NAMES.some((name) => {
    const { seats, beside, sign } = PLACES[name];
    /** @type {readonly (readonly [number, number])[]} */
    const all = [...seats, ...beside];
    return (
      all.some(([a, b]) => x > a - 10 && x < a + NAME + 2 && y > b - 16 && y < b + 6) ||
      (Math.abs(x - sign[0]) < 26 && y > sign[1] - 18 && y < sign[1] + 1)
    );
  });

/**
 * Where the fireflies are that circle the glade: spots on a way round it that is no exact oval. They pass behind
 * whoever sits there.
 * @returns {{ x: number, y: number, turn: number }[]} `turn` is which of the four steps a spot begins with
 */
export function swarm() {
  const { middle, light } = PLACES.fireflies;
  return Array.from({ length: SPOTS }, (_, i) => {
    const way = (2 * Math.PI * i) / SPOTS;
    const swell = 1 + 0.07 * Math.sin(5 * way) + 0.06 * Math.sin(3 * way + 1);
    return {
      x: Math.round(middle[0] + 8 + Math.cos(way) * light[0] * swell),
      y: Math.round(middle[1] + Math.sin(way) * light[1] * swell),
      turn: (SPOTS - i) % 4,
    };
  }).filter(({ x, y }) => !isTaken(x, y));
}

const MOST = 6; // subagents that are drawn, and from seven on one fewer, with a number after them

/**
 * Which of a session's subagents are drawn at its feet, and how many are only counted.
 * @param {Pick<Session, "helpers" | "more">} session
 */
export function troop({ helpers, more }) {
  const all = helpers.length + more;
  const drawn = helpers.slice(0, all > MOST ? MOST - 1 : MOST);
  return { drawn, rest: all - drawn.length };
}

/** How high the leaves lie on a session that has finished: from a few in the first hour to a heap after a day. */
const HEAPS = [1, 4, 24]; // hours

/** @param {number} ms since it finished @returns {number} which of the pictures, from 0 */
export const heapOf = (ms) => HEAPS.filter((hours) => ms >= hours * FRESH_MS).length;

/**
 * Who sits where. Whoever has a seat keeps it when another one goes, so that nobody moves under the pointer. When a place and the grass beside it are full, who sleeps goes without a seat first, and who needs
 * the person never does while anybody else could.
 * @param {ReadonlyMap<PlaceName, Grove>} homes
 * @param {ReadonlyMap<string, number>} [before] the number of the seat each session had, by address
 * @returns {{ boards: Board[], seats: Seat[], taken: Map<string, number> }}
 */
export function seat(homes, before = new Map()) {
  /** @type {Board[]} */
  const boards = [];
  /** @type {Seat[]} */
  const seats = [];
  /** @type {Map<string, number>} */
  const taken = new Map();
  for (const [place, grove] of homes) {
    const { sign, seats: own, beside } = PLACES[place];
    const spots = [...own, ...beside];
    const leaving = LEAVES.flatMap((status) => grove.sessions.filter((one) => one.status === status).toReversed());
    const more = new Set(leaving.slice(0, Math.max(0, grove.sessions.length - spots.length)));
    const sitting = grove.sessions.filter((one) => !more.has(one));
    /** @type {Set<number>} */
    const used = new Set();
    for (const { address } of sitting) {
      const old = before.get(address);
      if (old === undefined || old >= spots.length || used.has(old)) continue;
      taken.set(address, old);
      used.add(old);
    }
    for (const session of sitting) {
      const i = taken.get(session.address) ?? spots.findIndex((_, n) => !used.has(n));
      used.add(i);
      taken.set(session.address, i);
      const [x, y] = spots[i] ?? sign;
      seats.push({ session, x, y });
    }
    const hidden = grove.sessions.filter((one) => more.has(one));
    boards.push({ place, id: grove.id, name: grove.name, x: sign[0], y: sign[1], more: hidden });
  }
  return { boards, seats, taken };
}

const EDGE = 10; // pixels between a creature or a name and the edge of the window
const NAME = 36; // pixels: the room a name has beside its creature
const NAME_PX = 84; // what a line of LINE letters needs, in Herdr's px
const LINE = 14;
const ACROSS = NAMES.flatMap((name) => {
  /** @type {readonly (readonly [number, number])[]} */
  const seats = [...PLACES[name].seats, ...PLACES[name].beside];
  return seats.map(([x]) => x);
});
const LEFT = Math.min(...ACROSS) - EDGE;
const RIGHT = Math.max(...ACROSS) + NAME + EDGE;
const TOP = Math.min(...Object.values(PLACES).map((place) => place.sign[1])) - 24;

/**
 * Whether the places can be told apart and their names read in what shows of the landscape.
 * @param {{ left: number, right: number, top: number, pixel: number, zoom: number }} view
 */
export const hasRoom = ({ left, right, top, pixel, zoom }) =>
  left <= LEFT && right >= RIGHT && top <= TOP && (NAME * pixel) / zoom >= NAME_PX;

/** @param {string} text @param {number} most */
const cut = (text, most) => (text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text);

/**
 * A name in one line or two, broken where they come out most alike. 24 letters always fit; of a longer one the end goes.
 * @param {string} name
 * @returns {string[]}
 */
export function lines(name) {
  const words = name.split(/\s+/u).filter(Boolean);
  const whole = words.join(" ");
  if (whole.length <= LINE) return [whole];
  let best = [whole];
  let widest = Number.POSITIVE_INFINITY;
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const first = pair[0]?.length ?? 0;
    // Of a name too long for two lines the first is as full as can be.
    const wide =
      whole.length > 2 * LINE ? (first > LINE + 2 ? 1000 + first : 100 - first) : Math.max(first, pair[1]?.length ?? 0);
    if (wide < widest) [best, widest] = [pair, wide];
  }
  return best.map((line) => cut(line, LINE + 2));
}
