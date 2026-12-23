// Antigravity CLI's conversations: a folder each under `~/.gemini/antigravity-cli/brain/`. Each run of the program
// writes a log of its own, which says its process and every conversation it sends something to; that is how a
// terminal's conversation is found.

import { asRecord } from "../core/python.js";
import { readAntigravity } from "../core/readers/antigravity.js";
import { parseRecord } from "../core/records.js";
import { feedEvents } from "../core/session-events.js";
import { descendsFrom } from "../shared/process-tree.js";
import { processesAt } from "./claude-sessions.js";
import { eventCalls, eventFacts } from "./event-program.js";
import { remembered } from "./store.js";

/** @import { Host } from "./host-type.js" */
/** @import { Found, Program } from "./programs.js" */
/** @import { Store } from "./store.js" */

/** How long which conversation a terminal has is believed. */
export const FOUND_MS = 15_000;
const LOG = /^cli-\d+_\d+\.log$/u;
/** Logs looked at, newest first. Asking for the limits leaves one each time, so there are many. */
const LOGS = 600;
const PROCESS = /Starting language server process with pid (\d+)/u;
const CONVERSATION = /onversation ([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/gu;

/** @param {Host} host */
const home = (host) => `${host.home}/.gemini/antigravity-cli`;

/** @param {Host} host @param {string} id */
const transcriptOf = (host, id) => `${home(host)}/brain/${id}/.system_generated/logs/transcript_full.jsonl`;

/**
 * The process a log is of, which its first lines say and which never changes.
 * @param {Host} host
 * @param {Store} store
 * @param {string} name
 * @returns {Promise<number>} 0 while it does not say so
 */
function processOf(host, store, name) {
  return remembered(store, host.now(), `antigravity-log:${name}`, Number.POSITIVE_INFINITY, async () => {
    const text = await host.readText(`${home(host)}/log/${name}`);
    return Number(PROCESS.exec(text ?? "")?.[1] ?? 0);
  });
}

/**
 * @param {Host} host
 * @param {Store} store
 * @param {number} pid
 * @returns {Promise<Found | undefined>}
 */
async function findConversation(host, store, pid) {
  const { parents } = await processesAt(host, store);
  const names = (await host.listDir(`${home(host)}/log`))
    .filter((name) => LOG.test(name))
    .sort()
    .reverse();
  for (const name of names.slice(0, LOGS)) {
    const owner = await processOf(host, store, name);
    if (owner === 0) store.memo.delete(`antigravity-log:${name}`); // it has only just begun
    if (owner === 0 || !parents.has(owner) || !descendsFrom(owner, pid, parents)) continue;
    const log = (await host.readText(`${home(host)}/log/${name}`)) ?? "";
    const id = [...log.matchAll(CONVERSATION)].at(-1)?.[1];
    if (id === undefined) return { transcript: undefined };
    const history = (await host.readText(`${home(host)}/history.jsonl`)) ?? "";
    const prompted = history.split("\n").findLast((line) => line.includes(id));
    const folder = asRecord(prompted === undefined ? null : parseRecord(prompted)).workspace;
    const path = transcriptOf(host, id);
    return {
      transcript: (await host.exists(path)) ? path : undefined,
      ...(typeof folder === "string" ? { folder } : {}),
    };
  }
  return undefined;
}

/** @type {Program} */
export const antigravity = {
  name: "Antigravity",
  find: async (host, store, { pid }) =>
    remembered(store, host.now(), `antigravity:${pid}`, FOUND_MS, () => findConversation(host, store, pid)),
  locate: async (host, _store, id) =>
    (await host.exists(transcriptOf(host, id))) ? transcriptOf(host, id) : undefined,
  reader: {
    prefix: "antigravity-",
    id: (transcript) => transcript.split("/").at(-4) ?? "",
    feed: (state, lines, placed) => feedEvents(readAntigravity, state, lines, placed),
  },
  calls: () => eventCalls(readAntigravity),
  facts: (host, store, state) => eventFacts(host, store, state, true),
};
