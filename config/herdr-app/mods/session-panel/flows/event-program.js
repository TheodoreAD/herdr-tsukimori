// What the programs whose files are read as events (core/session-events.js) have in common.

import { buildFacts } from "../core/facts.js";
import { readEventCalls } from "../core/session-events.js";
import { runtimesAt, vcsAt } from "./facts.js";

/** @import { EventReader } from "../core/session-events.js" */
/** @import { Json, SessionState } from "../core/types.js" */
/** @import { Host } from "./host-type.js" */
/** @import { CallReader } from "./programs.js" */
/** @import { Store } from "./store.js" */

/**
 * @param {EventReader} read
 * @returns {CallReader} one for each file, since a reader may remember the lines before
 */
export function eventCalls(read) {
  /** @type {Json} */
  const carry = {};
  return (lines, wanted, full, found) => readEventCalls(read, carry, lines, wanted, full, found);
}

/**
 * What the header shows of a session, all of it from its own file and its folder.
 * @param {Host} host
 * @param {Store} store
 * @param {SessionState} state
 * @param {boolean} estimated whether what it cost is worked out here, and not the program's own count
 * @returns {Promise<Json>}
 */
export async function eventFacts(host, store, state, estimated) {
  const folder = state.cwd;
  const [vcs, runtimes] = folder
    ? await Promise.all([vcsAt(host, store, folder), runtimesAt(host, store, folder)])
    : [{}, {}];
  return { ...buildFacts(state, {}, {}, vcs, runtimes), usd_estimated: estimated };
}
