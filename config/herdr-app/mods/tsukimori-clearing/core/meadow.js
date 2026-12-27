// Who stands in the clearing, and where. A space is a grove with a stone lantern; each session in it is a
// spirit; a session that another one started stands after it, whatever space it works in, since the scene
// shows who works for whom; and a session's subagents are lights over it. Pure: facts in, places out.
//
// Places are in pixels of the painted landscape (tasks/clearing_scenery.py), `x` from its left and `y`
// from its top, and are where something's feet are.

import { askedBySession, shownStatus } from "../shared/waiting.js";

/** @typedef {"working" | "blocked" | "done" | "idle"} Status */
/** @typedef {{ model: string | null, effort: string | null }} Runs */
/** @typedef {{ id: string, name: string, runs: Runs }} Helper a subagent */

/**
 * @typedef {object} AgentFacts what is read of one of Herdr's agents
 * @property {string} address
 * @property {string} space
 * @property {string} tab
 * @property {string} pane
 * @property {string} title
 * @property {Status} status
 * @property {boolean} focused
 * @property {number | null} [since] when its state last changed, in epoch milliseconds
 * @property {{ name: string }} program
 */

/** @typedef {{ id: string, name: string, folder?: string, tabs: readonly { id: string, name: string, named: boolean }[] }} SpaceFacts */

/**
 * @typedef {object} Session
 * @property {string} address
 * @property {string} space
 * @property {string} tab
 * @property {string} pane
 * @property {string} name
 * @property {string} home the name of the space it works in
 * @property {Status} status
 * @property {boolean} dialog whether its own dialog waits, and not a question it asked
 * @property {boolean} focused
 * @property {string | null} starter the name of the session that started it
 * @property {Helper[]} helpers its running subagents, at most HELPERS of them
 * @property {number} more how many more it runs
 * @property {number | null} since when its state last changed
 * @property {{ name: string | null, here: boolean } | null} driver the session whose it is to close, and whether that one
 *   still runs; null when it is the person's
 * @property {string[] | null} keeps what speaks against closing it; none means that it is safe, null that it is not at
 *   rest or not the person's to close
 */

/** @typedef {{ id: string, name: string, folder: string, sessions: Session[] }} Grove */

/** How many subagents are drawn over a session. The rest are a number. */
export const HELPERS = 7;

/** @param {unknown} value @returns {value is Record<string, unknown>} */
export const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
/** @param {unknown} value */
export const textOrNull = (value) => (typeof value === "string" && value !== "" ? value : null);

/**
 * @param {unknown} published what herdr-sessions says of running subagents, by address
 * @param {unknown} models what each session runs on, by address
 * @param {string} address
 * @returns {{ helpers: Helper[], more: number }}
 */
export function helpersOf(published, models, address) {
  const mine = isRecord(published) ? published[address] : undefined;
  const all = (Array.isArray(mine) ? mine : []).filter(isRecord);
  const session = isRecord(models) ? models[address] : undefined;
  return {
    helpers: all.slice(0, HELPERS).map((one) => {
      // One that names no model runs on its session's.
      const from = textOrNull(one.model) === null && isRecord(session) ? session : one;
      return {
        id: String(one.id),
        name: String(one.name),
        runs: { model: textOrNull(from.model), effort: textOrNull(from.effort) },
      };
    }),
    more: Math.max(0, all.length - HELPERS),
  };
}

/**
 * @typedef {object} Facts
 * @property {readonly AgentFacts[]} agents
 * @property {readonly SpaceFacts[]} spaces
 * @property {readonly unknown[]} terminals as Herdr lists them: `parent` says who started one
 * @property {unknown} published
 * @property {unknown} models
 * @property {unknown} [questions] the open ones, as herdr-sessions published them
 * @property {unknown} [drivers] by address, whose each session is to close; without an entry it is not known
 * @property {unknown} [unsaved] by address, what git says is not saved; without an entry it is not known
 */

/** What is said where git gave no answer. */
export const NOT_KNOWN = "not known whether its work is saved";

/**
 * Whose a session is to close. One that another session started is that one's, and the person is asked nothing about
 * it, whether its driver still runs or not. What was handed over is the person's.
 * @param {unknown} drivers
 * @param {string} address
 * @param {string | null} starter the name of the session Herdr says it was started from
 * @returns {{ known: boolean, driver: Session["driver"] }}
 */
function whose(drivers, address, starter) {
  const said = isRecord(drivers) ? drivers[address] : undefined;
  if (isRecord(said))
    return {
      known: true,
      driver: said.own === true ? null : { name: textOrNull(said.name) ?? starter, here: said.here === true },
    };
  return { known: false, driver: starter === null ? null : { name: starter, here: true } };
}

/** @param {number} n @param {string} one @param {string} many */
const some = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * What speaks against closing a session that has finished and asks nothing. Whatever is not known does.
 * @param {number} subagents
 * @param {number} workers the sessions it started that are still there
 * @param {unknown} unsaved
 * @param {boolean} [known] whether it is known to be the person's
 * @returns {string[]}
 */
export function keepsOpen(subagents, workers, unsaved, known = true) {
  const reasons = [
    ...(subagents > 0 ? [`${some(subagents, "subagent", "subagents")} at work`] : []),
    ...(workers > 0 ? [`${some(workers, "session", "sessions")} it started`] : []),
  ];
  if (!known || !isRecord(unsaved) || typeof unsaved.files !== "number" || typeof unsaved.commits !== "number")
    return [...reasons, NOT_KNOWN];
  return [
    ...reasons,
    ...(unsaved.files > 0 ? [`${some(unsaved.files, "file", "files")} not committed`] : []),
    ...(unsaved.commits > 0 ? [`${some(unsaved.commits, "commit", "commits")} on no remote`] : []),
  ];
}

/**
 * @param {Facts} facts
 * @returns {Grove[]} the spaces that have an agent, in the sidebar's order
 */
export function groves({ agents, spaces, terminals, published, models, questions, unsaved, drivers }) {
  const asked = askedBySession(questions);
  const byAddress = new Map(agents.map((agent) => [agent.address, agent]));
  /** @type {Map<string, string>} */
  const starters = new Map();
  for (const terminal of terminals) {
    if (!isRecord(terminal) || typeof terminal.address !== "string" || typeof terminal.parent !== "string") continue;
    if (byAddress.has(terminal.address) && byAddress.has(terminal.parent))
      starters.set(terminal.address, terminal.parent);
  }
  const home = new Map(spaces.map((space) => [space.id, space]));
  /** @param {AgentFacts} agent */
  const nameOf = (agent) => {
    const tab = home.get(agent.space)?.tabs.find((one) => one.id === agent.tab);
    return (tab?.named ? tab.name : agent.title.replace(/^[^\p{L}\p{N}]+/u, "")) || agent.program.name;
  };
  /** @type {Set<string>} */
  const seen = new Set();
  /** @param {AgentFacts} agent @returns {Session[]} it, and after it what it started, depth first */
  const family = (agent) => {
    if (seen.has(agent.address)) return [];
    seen.add(agent.address);
    const starter = byAddress.get(starters.get(agent.address) ?? "");
    const started = agents.filter((other) => starters.get(other.address) === agent.address);
    const status = shownStatus(agent.status, asked.get(agent.address) ?? []);
    const theirs = helpersOf(published, models, agent.address);
    const saved = isRecord(unsaved) ? unsaved[agent.address] : undefined;
    const { known, driver } = whose(drivers, agent.address, starter === undefined ? null : nameOf(starter));
    /** @type {Session} */
    const session = {
      address: agent.address,
      space: agent.space,
      tab: agent.tab,
      pane: agent.pane,
      name: nameOf(agent),
      home: home.get(agent.space)?.name ?? "",
      status,
      dialog: agent.status === "blocked",
      focused: agent.focused,
      since: agent.since ?? null,
      starter: starter === undefined ? null : nameOf(starter),
      ...theirs,
      driver,
      keeps:
        (status === "idle" || status === "done") && driver === null
          ? keepsOpen(theirs.helpers.length + theirs.more, started.length, saved, known)
          : null,
    };
    return [session, ...started.flatMap(family)];
  };
  /** @param {(agent: AgentFacts) => boolean} heads */
  const gather = (heads) =>
    spaces.map((space) => ({
      id: space.id,
      name: space.name,
      folder: space.folder ?? "",
      sessions: agents.filter((agent) => agent.space === space.id && heads(agent)).flatMap(family),
    }));
  const first = gather((agent) => !starters.has(agent.address));
  // Two that name each other as their starter have no head, and still show.
  const rest = gather(() => true);
  return first
    .map((grove, i) => ({ ...grove, sessions: [...grove.sessions, ...(rest[i]?.sessions ?? [])] }))
    .filter((grove) => grove.sessions.length > 0);
}

/** @typedef {{ id: string, name: string, x: number, y: number }} Sign a grove's lantern */
/** @typedef {{ session: Session, x: number, y: number, from: number | null }} Place `from` is where its starter's line of lights begins */

const SIGN = 44;
const CELLS = [76, 68, 60, 48]; // the widest that needs no further row, so that names have room
const TIGHT = 40;
const GAP = 16; // between two groves
// The rows, by how many are needed: where the feet stand. The pond and the great trees end above them, but for
// the fifth row, which is behind the pond.
const ROWS = [[396], [356, 412], [336, 380, 424], [320, 358, 396, 434], [256, 320, 358, 396, 434]];
/** @type {readonly Status[]} who is left out first where there is no room for all */
export const LEAVES = ["idle", "done", "working", "blocked"];

/** @param {string} text */
export function jitter(text) {
  let n = 2166136261;
  for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
  return ((n >>> 7) % 9) - 4;
}

/**
 * Fills rows from the left; a grove that does not fit what is left of a row starts the next one, or, `packed`,
 * begins there and runs on.
 * @param {readonly Grove[]} all
 * @param {number} width
 * @param {number} cell
 * @param {boolean} [packed]
 */
function flow(all, width, cell, packed = false) {
  /** @returns {{ items: (Grove | Session)[], used: number }} */
  const empty = () => ({ items: [], used: 0 });
  let row = empty();
  const rows = [row];
  const nextRow = () => {
    row = empty();
    rows.push(row);
  };
  for (const grove of all) {
    const needs = SIGN + (packed ? 1 : grove.sessions.length) * cell;
    if (row.items.length > 0 && row.used + GAP + needs > width) nextRow();
    row.used += (row.items.length > 0 ? GAP : 0) + SIGN;
    row.items.push(grove);
    for (const session of grove.sessions) {
      if (row.used + cell > width) nextRow();
      row.items.push(session);
      row.used += cell;
    }
  }
  return rows;
}

/**
 * Those there is room for. Who sleeps is left out first and who needs the person last, from the end of the list.
 * @param {readonly Grove[]} all
 * @param {number} width
 * @returns {{ shown: Grove[], hidden: Session[] }}
 */
function fitting(all, width) {
  let shown = [...all];
  /** @type {Session[]} */
  const hidden = [];
  const leaving = LEAVES.flatMap((status) =>
    all.flatMap((grove) => grove.sessions.filter((one) => one.status === status)).toReversed(),
  );
  for (const one of leaving) {
    if (flow(shown, width, TIGHT, true).length <= ROWS.length) break;
    hidden.push(one);
    shown = shown
      .map((grove) => ({ ...grove, sessions: grove.sessions.filter((other) => other !== one) }))
      .filter((grove) => grove.sessions.length > 0);
  }
  return { shown, hidden };
}

/**
 * Where everyone stands between `left` and `right`.
 * @param {readonly Grove[]} all
 * @param {number} left
 * @param {number} right
 * @returns {{ signs: Sign[], places: Place[], cell: number, hidden: Session[] }} `cell` is the width each has; `hidden` found no room
 */
export function arrange(all, left, right) {
  const width = right - left;
  const { shown, hidden } = fitting(all, width);
  const narrowest = CELLS.at(-1) ?? TIGHT;
  const needed = flow(shown, width, narrowest).length;
  const packed = flow(shown, width, TIGHT).length > ROWS.length;
  const cell =
    needed > ROWS.length ? TIGHT : (CELLS.find((one) => flow(shown, width, one).length === needed) ?? narrowest);
  const rows = flow(shown, width, cell, packed);
  const feet = ROWS[rows.length - 1] ?? [];
  /** @type {Sign[]} */
  const signs = [];
  /** @type {Place[]} */
  const places = [];
  /** @type {Set<string>} */
  let family = new Set(); // the names in this grove so far: the lights begin only where a starter stands
  rows.forEach(({ items, used }, r) => {
    const y = feet[r] ?? 0;
    const breaks = items.filter((item, i) => i > 0 && "sessions" in item).length;
    const spare = Math.min(44, breaks > 0 ? (width - used) / (breaks + 1) : 0);
    let x = left + (width - used - spare * breaks) / 2;
    /** @type {Place | null} */
    let before = null;
    items.forEach((item, i) => {
      if ("sessions" in item) {
        if (i > 0) x += GAP + spare;
        signs.push({ id: item.id, name: item.name, x: Math.round(x + SIGN / 2), y });
        x += SIGN;
        before = null;
        family = new Set();
        return;
      }
      // Forward when it needs the person, and otherwise a little up or down so that no row is a parade.
      const step = item.status === "blocked" ? 7 : jitter(item.address);
      /** @type {Place} */
      const place = {
        session: item,
        x: Math.round(x + cell / 2),
        y: y + step,
        from: item.starter === null || before === null || !family.has(item.starter) ? null : before.x,
      };
      family.add(item.name);
      places.push(place);
      before = place;
      x += cell;
    });
  });
  return { signs, places, cell, hidden };
}

/**
 * How many sessions are in each state, for the bar.
 * @param {readonly Grove[]} all
 * @param {ReadonlySet<string>} needing the sessions with something that waits and was not put off
 * @returns {Record<Status | "later" | "safe", number>} `later` are those whose every question was put off, `safe` those
 *   that can be closed: not among the idle, but one that was not read yet is among the done too
 */
export function tally(all, needing) {
  const count = { working: 0, blocked: 0, done: 0, idle: 0, later: 0, safe: 0 };
  for (const { address, status, keeps } of all.flatMap((grove) => grove.sessions)) {
    if (needing.has(address)) count.blocked += 1;
    else if (status === "blocked") count.later += 1;
    else {
      const safe = keeps?.length === 0;
      if (safe) count.safe += 1;
      if (status in count && !(safe && status === "idle")) count[status] += 1;
    }
  }
  return count;
}
