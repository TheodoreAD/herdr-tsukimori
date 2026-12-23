// Reading a session's transcript and its subagents'. One can be hundreds of megabytes and the mod has no
// stat and no ranged read of its own, so a file is read as it grows, from a cursor (shared/append-reader.js,
// which also says how a file herdr-core refuses is read), and what is wanted of it is kept as it goes: the
// parse of what was read is remembered in memory and now and then written under the app's data folder,
// with the cursor it reached, so that a run reads only what was appended since.
import { reportReader } from "../core/call-details.js";
import { or, pyStr, truthy } from "../core/python.js";
import { agentMeta, feedAgent, isRunning, newAgent } from "../core/subagents.js";
import { CACHE_VERSION, emptyState, feed } from "../core/turns.js";
import { readAppended, TranscriptGone, TranscriptRewritten } from "../shared/append-reader.js";
import { DataError, HostError } from "../shared/errors.js";
import { isRecord } from "../shared/json.js";
import { baseName } from "../shared/text.js";
import { keepState } from "./store.js";

/** @import { Host } from "./host-type.js" */
/** @import { Placed } from "../core/types.js" */
/** @import { Agent, SessionState } from "../core/types.js" */
/** @import { Store } from "./store.js" */

/** A finished subagent is read again every this many polls at the soonest, for what it wrote while nobody looked. */
export const FINISHED_RECHECK = 20;
/** Of those that are only read now and then, how many at one poll. Each is a program, and one session had 248: all at
 * once took 10 to 28 s. */
export const RECHECKED_AT_ONCE = 4;
/** A subagent that has not changed for this many reads is looked at less often. */
const QUIET_READS = 3;
/** How many folders deep under `subagents/` a transcript is looked for (`workflows/<id>/agent-….jsonl` is two). */
const SUBAGENT_DEPTH = 3;
const QUIET_RECHECK = 8;

/**
 * @param {string} a
 * @param {string} b
 * @returns {number} the order of two paths by their parts, as Python orders `Path`s
 */
function byParts(a, b) {
  const left = a.split("/");
  const right = b.split("/");
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const x = left[i] ?? "";
    const y = right[i] ?? "";
    if (x !== y) return x < y ? -1 : 1;
  }
  return left.length - right.length;
}

/**
 * @param {string} transcript
 * @returns {string} the folder of the subagents' transcripts that sits beside it
 */
export function subagentFolder(transcript) {
  return `${transcript.replace(/\.[^./\\]*$/u, "")}/subagents`;
}

/** @param {string} path a subagent's transcript @returns {string} the file beside it that says what it is */
const metaOf = (path) => `${path.replace(/\.[^./]*$/u, "")}.meta.json`;

/**
 * The subagents of a session, from the names in their folder, which needs no program and no size.
 * @param {Host} host
 * @param {string} transcript
 * @returns {Promise<{ name: string, path: string }[]>} their transcripts, in order
 */
export async function subagentFiles(host, transcript) {
  const folder = subagentFolder(transcript);
  /** @type {string[]} */
  const found = [];
  /**
   * The runtime lists names and cannot say which is a folder, so a name with no dot is tried as one.
   * @param {string} relative
   * @param {number} depth
   */
  const walk = async (relative, depth) => {
    const names = await host.listDir(relative === "" ? folder : `${folder}/${relative}`);
    for (const name of names) {
      const here = relative === "" ? name : `${relative}/${name}`;
      if (name.endsWith(".jsonl")) found.push(here);
      else if (!name.includes(".") && depth < SUBAGENT_DEPTH) await walk(here, depth + 1);
    }
  };
  await walk("", 0);
  return found.map((name) => ({ name, path: `${folder}/${name}` })).sort((a, b) => byParts(a.name, b.name));
}

/**
 * Whether a subagent is worth a call this poll. A running one always is, and one just marked as finished until
 * there is nothing more. One that has ended or stopped changing is looked at now and then, in its turn, because
 * without a size there is no cheap way to ask a file whether it grew.
 * @param {import("../core/types.js").Agent} agent
 * @param {boolean} running
 * @param {number} poll which poll this is
 * @param {{ turn: number, count: number }} [place] which of how many it is, so that not all have the same turn
 * @returns {boolean}
 */
export function dueForRead(agent, running, poll, { turn, count } = { turn: 0, count: 1 }) {
  if (agent.call === null || agent.lines === 0) return true; // never read, or not known by its call yet
  if (running) return true;
  if (agent.finished && agent.quiet === 0) return true;
  const over = agent.finished || agent.ended;
  if (!over && agent.quiet < QUIET_READS) return true;
  const every = Math.max(over ? FINISHED_RECHECK : QUIET_RECHECK, Math.ceil(count / RECHECKED_AT_ONCE));
  return (poll + turn) % every === 0;
}

/**
 * Notes whether a subagent is marked as finished. One that no longer is was sent another message and works again; one
 * that newly is has its last lines still to be read.
 * @param {Agent} agent changed in place
 * @param {boolean} finished
 */
function noteFinish(agent, finished) {
  if (agent.finished && !finished) agent.ended = false;
  // A parse kept by an earlier version of the mod does not say; one whose end was read has nothing left.
  const known = agent.finished ?? (finished && agent.ended);
  if (known !== finished) agent.quiet = 0;
  agent.finished = finished;
}

/**
 * Counts what the session's subagents have used since the last run.
 * @param {Host} host
 * @param {SessionState} state
 * @param {string} transcript
 * @param {number} poll
 * @returns {Promise<boolean>} true when one had more
 */
async function readAgents(host, state, transcript, poll) {
  let grew = false;
  const files = await subagentFiles(host, transcript);
  // Read together they cost next to nothing, and they say who was resumed.
  const metas = await Promise.all(files.map((file) => host.readText(metaOf(file.path))));
  for (const [turn, file] of files.entries()) {
    const seen = Object.hasOwn(state.agents, file.name) ? state.agents[file.name] : undefined;
    const agent = seen ?? newAgent();
    state.agents[file.name] = agent;
    const meta = agentMeta(metas[turn] ?? null);
    noteFinish(agent, truthy(meta.finished));
    if (!dueForRead(agent, agent.running, poll, { turn, count: files.length })) continue;
    agent.call = or(agent.call, meta.toolUseId === undefined ? null : pyStr(meta.toolUseId));
    agent.type = pyStr(or(meta.agentType, ""));
    const before = agent.offset;
    try {
      await readAppended(host, file.path, agent, (lines, placed) => feedAgent(state, agent, lines, placed));
    } catch (error) {
      if (error instanceof TranscriptRewritten)
        state.agents[file.name] = newAgent(); // read again from its start
      else if (!(error instanceof HostError || error instanceof DataError)) throw error; // gone since it was listed
    }
    agent.quiet = agent.offset === before ? agent.quiet + 1 : 0;
    const running = isRunning(meta, agent);
    grew = grew || agent.offset !== before || running !== agent.running;
    agent.running = running;
  }
  return grew;
}

/**
 * How one program's session files are read.
 * @typedef {object} TranscriptReader
 * @property {string} prefix before the names of its sessions in this mod's cache
 * @property {(transcript: string) => string} id the session's id, from its file's path
 * @property {(state: SessionState, lines: readonly string[], placed?: Placed) => void} feed
 * @property {AgentFiles} [agents] for a program whose subagents have files of their own
 */

/** @typedef {{ name: string, path: string }} AgentFile `name` is its key in the state's `agents` */

/**
 * The files of a session's subagents.
 * @typedef {object} AgentFiles
 * @property {(host: Host, store: Store, state: SessionState | null, transcript: string) => Promise<AgentFile[]>} list
 * @property {(host: Host, store: Store, state: SessionState, transcript: string, poll: number) => Promise<boolean>} read
 *   what is new in them, into the state: true when there was any
 * @property {(host: Host, file: AgentFile, agent: Agent | undefined) => Promise<{ call: string | null, running: boolean }>} whose
 *   which call started it, and whether it is still at work
 * @property {() => { feed: (lines: string[]) => void | false, text: () => string }} report a reader of what it
 *   reported, for one file
 */

/** @type {TranscriptReader} */
export const CLAUDE_READER = {
  prefix: "",
  id: (transcript) => baseName(transcript).replace(/\.[^.]*$/u, ""),
  feed,
  agents: {
    list: (host, _store, _state, transcript) => subagentFiles(host, transcript),
    read: (host, _store, state, transcript, poll) => readAgents(host, state, transcript, poll),
    async whose(host, file, agent) {
      const meta = agentMeta(await host.readText(metaOf(file.path)));
      return { call: pyStr(meta.toolUseId), running: isRunning(meta, agent ?? { ended: false }) };
    },
    report: reportReader,
  },
};

/**
 * @param {unknown} found
 * @returns {found is SessionState}
 */
function isState(found) {
  return (
    isRecord(found) &&
    found.version === CACHE_VERSION &&
    typeof found.offset === "number" &&
    typeof found.lines === "number" &&
    isRecord(found.call_at) &&
    Array.isArray(found.turns) &&
    isRecord(found.tool_index) &&
    isRecord(found.titles) &&
    isRecord(found.counted) &&
    isRecord(found.agent_calls) &&
    isRecord(found.agents)
  );
}

/**
 * What an earlier run wrote down about a session, when it can still be used.
 * @param {Host} host
 * @param {string} id
 * @returns {Promise<SessionState | null>}
 */
async function readCached(host, id) {
  try {
    const text = await host.readCache(`${id}.json`);
    const found = text === null ? null : JSON.parse(text);
    return isState(found) ? found : null;
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof HostError) return null;
    throw error;
  }
}

/**
 * @param {Host} host
 * @param {Store} store
 * @param {string} id
 * @param {SessionState} state
 */
async function persist(host, store, id, state) {
  const now = host.now();
  if (now - (store.saved.get(id) ?? Number.NEGATIVE_INFINITY) < store.persistEveryMs) return;
  store.saved.set(id, now);
  try {
    await host.writeCache(`${id}.json`, JSON.stringify(state));
  } catch (error) {
    if (!(error instanceof HostError)) throw error; // a cache that cannot be written only costs the next run a longer read
  }
}

/**
 * The parsed transcript, reading only what was appended since the last look. A load changes the kept parse
 * as it goes, so there is one at a time for a session: opening a row while the panel polls waits for the
 * poll's load instead of adding the same lines a second time.
 * @param {Host} host
 * @param {Store} store
 * @param {string} transcript
 * @param {TranscriptReader} [reader] how that program's files are read
 * @returns {Promise<SessionState>}
 * @throws {DataError} when the transcript is gone
 * @throws {HostError} when it could not be read, or the load was given up (abandonLoads)
 */
export async function loadSession(host, store, transcript, reader = CLAUDE_READER) {
  // Another program's sessions are kept under its name, so that no two ids can meet.
  const id = `${reader.prefix}${reader.id(transcript)}`;
  const underWay = store.loads.get(id);
  if (underWay !== undefined) return underWay.state;
  let abandon = () => {};
  /** @type {Promise<never>} */
  const givenUp = new Promise((_resolve, reject) => {
    abandon = () => reject(new HostError("the read of the session was given up"));
  });
  const load = { state: Promise.race([readSession(host, store, transcript, id, reader), givenUp]), abandon };
  store.loads.set(id, load);
  try {
    return await load.state;
  } finally {
    if (store.loads.get(id) === load) store.loads.delete(id);
  }
}

/**
 * Give up every load under way. The engine can end one without a word, and then it never settles and
 * whoever waits for it waits for good. What it had half added to the parse goes too: the next load starts
 * from the last parse that was written out.
 * @param {Store} store
 */
export function abandonLoads(store) {
  for (const [id, load] of store.loads) {
    store.states.delete(id);
    load.abandon();
  }
  store.loads.clear();
}

/**
 * @param {Host} host
 * @param {Store} store
 * @param {string} transcript
 * @param {string} id
 * @param {TranscriptReader} reader
 * @returns {Promise<SessionState>}
 */
async function readSession(host, store, transcript, id, reader) {
  let state = store.states.get(id) ?? (await readCached(host, id)) ?? emptyState();
  if (state.version !== CACHE_VERSION) state = emptyState(); // a new format
  for (let attempt = 0; ; attempt++) {
    const before = state.offset;
    try {
      await readAppended(
        host,
        transcript,
        state,
        (lines, placed) => reader.feed(state, lines, placed),
        store.loadBytes,
      );
    } catch (error) {
      if (error instanceof TranscriptGone) store.states.delete(id);
      if (error instanceof TranscriptRewritten && attempt === 0) {
        state = emptyState(); // a replaced transcript: all of it again
        continue;
      }
      throw error;
    }
    store.polls += 1;
    const more = await reader.agents?.read(host, store, state, transcript, store.polls);
    const grew = more || state.offset !== before;
    keepState(store, id, state);
    if (grew) await persist(host, store, id, state);
    return state;
  }
}
