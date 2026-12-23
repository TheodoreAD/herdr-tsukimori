// Antigravity CLI's conversations. How the one of a terminal is found is in shared/antigravity-sessions.js.

import { readAntigravity } from "../core/readers/antigravity.js";
import { feedEvents } from "../core/session-events.js";
import { antigravityFile, findAntigravitySession } from "../shared/antigravity-sessions.js";
import { remembered } from "../shared/remembered.js";
import { processesAt } from "./claude-sessions.js";
import { eventCalls, eventFacts } from "./event-program.js";

/** @import { Host } from "./host-type.js" */
/** @import { Found, Program } from "./programs.js" */
/** @import { Store } from "./store.js" */

/** How long which conversation a terminal has is believed. */
export const FOUND_MS = 15_000;

/**
 * @param {Host} host
 * @param {Store} store
 * @param {number} pid
 * @returns {Promise<Found | undefined>}
 */
async function findConversation(host, store, pid) {
  const found = await findAntigravitySession(host, store, pid, (await processesAt(host, store)).parents);
  if (found === undefined) return undefined;
  return { transcript: found.path, ...(found.folder === null ? {} : { folder: found.folder }) };
}

/** @type {Program} */
export const antigravity = {
  name: "Antigravity",
  find: async (host, store, { pid }) =>
    remembered(store, host.now(), `antigravity:${pid}`, FOUND_MS, () => findConversation(host, store, pid)),
  locate: (host, _store, id) => antigravityFile(host, id),
  reader: {
    prefix: "antigravity-",
    id: (transcript) => transcript.split("/").at(-4) ?? "",
    feed: (state, lines, placed) => feedEvents(readAntigravity, state, lines, placed),
  },
  calls: () => eventCalls(readAntigravity),
  facts: (host, store, state) => eventFacts(host, store, state, true),
};
