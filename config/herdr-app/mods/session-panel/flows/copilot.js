// GitHub Copilot CLI's sessions: a folder each under `~/.copilot/session-state/`, with the events in
// `events.jsonl`, the name and folder in `workspace.yaml`, and while a process has it open a file
// `inuse.<process id>.lock`, which is how the session of a terminal is found.

import { readCopilot, workspaceFields } from "../core/readers/copilot.js";
import { firstLine, PROMPT_CHARS } from "../core/records.js";
import { feedEvents } from "../core/session-events.js";
import { descendsFrom } from "../shared/process-tree.js";
import { processesAt } from "./claude-sessions.js";
import { eventCalls, eventFacts } from "./event-program.js";
import { remembered } from "./store.js";

/** @import { Host } from "./host-type.js" */
/** @import { Found, Program } from "./programs.js" */
/** @import { Store } from "./store.js" */

/** How long which session a terminal has is believed: `/new` and `/resume` change it within one process. */
export const FOUND_MS = 15_000;
const EVENTS = "events.jsonl";
const LOCK = /^inuse\.(\d+)\.lock$/u;

/** @param {Host} host */
const sessionsFolder = (host) => `${host.home}/.copilot/session-state`;

/**
 * @param {Host} host
 * @param {Store} store
 * @param {number} pid
 * @returns {Promise<Found | undefined>}
 */
async function findSession(host, store, pid) {
  const { parents } = await processesAt(host, store);
  const folder = sessionsFolder(host);
  /** @type {{ found: Found, updated: string } | undefined} */
  let newest;
  for (const id of await host.listDir(folder)) {
    const names = await host.listDir(`${folder}/${id}`);
    const owner = names.map((name) => LOCK.exec(name)?.[1]).find((one) => one !== undefined);
    if (owner === undefined || !descendsFrom(Number(owner), pid, parents)) continue;
    // One process can hold two: the one it was started with and the one that was gone on with.
    const fields = workspaceFields(await host.readText(`${folder}/${id}/workspace.yaml`));
    const updated = `${names.includes(EVENTS) ? 1 : 0}${fields.updated_at ?? ""}`;
    if (newest !== undefined && newest.updated >= updated) continue;
    newest = {
      updated,
      found: {
        transcript: names.includes(EVENTS) ? `${folder}/${id}/${EVENTS}` : undefined,
        folder: fields.cwd,
        title: fields.name ? firstLine(fields.name, PROMPT_CHARS) : null,
      },
    };
  }
  return newest?.found;
}

/** @type {Program} */
export const copilot = {
  name: "Copilot",
  find: async (host, store, { pid }) =>
    remembered(store, host.now(), `copilot:${pid}`, FOUND_MS, () => findSession(host, store, pid)),
  locate: async (host, _store, id) => {
    const path = `${sessionsFolder(host)}/${id}/${EVENTS}`;
    return (await host.exists(path)) ? path : undefined;
  },
  reader: {
    prefix: "copilot-",
    id: (transcript) => transcript.split("/").at(-2) ?? "",
    feed: (state, lines, placed) => feedEvents(readCopilot, state, lines, placed),
  },
  calls: () => eventCalls(readCopilot),
  facts: (host, store, state) => eventFacts(host, store, state, false),
};
