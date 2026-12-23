// GitHub Copilot CLI's sessions. How the one of a terminal is found is in shared/copilot-sessions.js.

import { readCopilot } from "../core/readers/copilot.js";
import { firstLine, PROMPT_CHARS } from "../core/records.js";
import { feedEvents } from "../core/session-events.js";
import { copilotFile, findCopilotSession } from "../shared/copilot-sessions.js";
import { remembered } from "../shared/remembered.js";
import { processesAt } from "./claude-sessions.js";
import { eventCalls, eventFacts } from "./event-program.js";

/** @import { Host } from "./host-type.js" */
/** @import { Found, Program } from "./programs.js" */
/** @import { Store } from "./store.js" */

/** How long which session a terminal has is believed: `/new` and `/resume` change it within one process. */
export const FOUND_MS = 15_000;

/**
 * @param {Host} host
 * @param {Store} store
 * @param {number} pid
 * @returns {Promise<Found | undefined>}
 */
async function findSession(host, store, pid) {
  const found = await findCopilotSession(host, pid, (await processesAt(host, store)).parents);
  if (found === undefined) return undefined;
  return {
    transcript: found.path,
    ...(found.folder === null ? {} : { folder: found.folder }),
    title: found.name && firstLine(found.name, PROMPT_CHARS),
  };
}

/** @type {Program} */
export const copilot = {
  name: "Copilot",
  find: async (host, store, { pid }) =>
    remembered(store, host.now(), `copilot:${pid}`, FOUND_MS, () => findSession(host, store, pid)),
  locate: (host, _store, id) => copilotFile(host, id),
  reader: {
    prefix: "copilot-",
    id: (transcript) => transcript.split("/").at(-2) ?? "",
    feed: (state, lines, placed) => feedEvents(readCopilot, state, lines, placed),
  },
  calls: () => eventCalls(readCopilot),
  facts: (host, store, state) => eventFacts(host, store, state, false),
};
