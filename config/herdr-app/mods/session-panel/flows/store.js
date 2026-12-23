// What one run of the mod remembers between polls, so that a poll that finds nothing new costs as
// little as it can: each session's parse, where each session's transcript is, which session runs under
// which terminal, and the answers of git and the toolchains for a few seconds. Nothing here is the
// truth, only a copy of it that is cheap to look at; a copy that is wrong is dropped and read again.

/** @import { Limits } from "../core/limits.js" */
/** @import { SessionState } from "../core/types.js" */
/** @import { Looked } from "./agent-models.js" */

/** How long a changed parse waits before it is written out again. */
export const PERSIST_MS = 15_000;
/** How much of a transcript one load parses, so a first look at a huge one is spread over several polls. */
export const LOAD_BYTES = 64 * 1024 * 1024;
const KEPT_SESSIONS = 8;

/**
 * @typedef {object} Store
 * @property {Map<string, SessionState>} states each session's parse, by session id; the newest last
 * @property {Map<string, { state: Promise<SessionState>, abandon: () => void }>} loads the load of each
 *   session that is under way, which a second caller waits for
 * @property {Map<string, number>} saved when each was last written out, epoch milliseconds
 * @property {Map<string, string>} transcripts where each session's transcript is
 * @property {Map<number, { recordPid: number | string, sessionId: string, at: number }>} pids which session
 *   runs under a terminal's shell, and when that was worked out
 * @property {Map<string, { at: number, value: unknown }>} memo answers that stay good for a while
 * @property {Map<string, Looked>} runsOn what each agent of another program runs on, by its terminal's address
 * @property {Limits | null} antigravity what Antigravity last said of its limits, null before the first look
 * @property {number} persistEveryMs
 * @property {number} loadBytes
 * @property {number} polls how many sessions' loads this run has made, which paces the looks at
 *   subagents that are done or quiet
 */

/**
 * @param {{ persistEveryMs?: number, loadBytes?: number }} [options]
 * @returns {Store}
 */
export function createStore(options = {}) {
  return {
    states: new Map(),
    loads: new Map(),
    saved: new Map(),
    transcripts: new Map(),
    pids: new Map(),
    memo: new Map(),
    runsOn: new Map(),
    antigravity: null,
    persistEveryMs: options.persistEveryMs ?? PERSIST_MS,
    loadBytes: options.loadBytes ?? LOAD_BYTES,
    polls: 0,
  };
}

/**
 * Keeps the session at the newest end of the store, and only the newest few.
 * @param {Store} store
 * @param {string} id
 * @param {SessionState} state
 */
export function keepState(store, id, state) {
  store.states.delete(id);
  store.states.set(id, state);
  for (const old of [...store.states.keys()].slice(0, -KEPT_SESSIONS)) store.states.delete(old);
}
