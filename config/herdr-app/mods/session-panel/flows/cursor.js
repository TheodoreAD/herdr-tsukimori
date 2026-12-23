// Chats of Cursor's command line program. How the one of a terminal is found is in shared/cursor-sessions.js.

import { readCursor } from "../core/readers/cursor.js";
import { feedEvents } from "../core/session-events.js";
import { cursorFile, findCursorSession } from "../shared/cursor-sessions.js";
import { remembered } from "../shared/remembered.js";
import { processesAt } from "./claude-sessions.js";
import { eventCalls, eventFacts } from "./event-program.js";

/** @import { Host } from "./host-type.js" */
/** @import { Found, Program } from "./programs.js" */
/** @import { Store } from "./store.js" */

/** How long which chat a terminal has is believed. */
export const FOUND_MS = 15_000;

/**
 * @param {Host} host
 * @param {Store} store
 * @param {number} pid
 * @returns {Promise<Found | undefined>}
 */
async function findChat(host, store, pid) {
  const found = await findCursorSession(host, pid, (await processesAt(host, store)).parents);
  if (found === undefined) return undefined;
  return { transcript: found.path, ...(found.folder === null ? {} : { folder: found.folder }) };
}

/** @type {Program} */
export const cursor = {
  name: "Cursor",
  find: async (host, store, { pid }) =>
    remembered(store, host.now(), `cursor:${pid}`, FOUND_MS, () => findChat(host, store, pid)),
  locate: (host, _store, id) => cursorFile(host, id),
  reader: {
    prefix: "cursor-",
    id: (transcript) => transcript.split("/").at(-2) ?? "",
    // Its calls are known by where they stand in the file, so one that is opened is counted to from the top.
    feed: (state, lines) => feedEvents(readCursor, state, lines),
  },
  calls: () => eventCalls(readCursor),
  facts: (host, store, state) => eventFacts(host, store, state, false),
};
