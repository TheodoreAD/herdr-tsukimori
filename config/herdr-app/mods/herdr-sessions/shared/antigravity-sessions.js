// Copy of shared/antigravity-sessions.js: edit the source, then run `inv herdr.sync-shared`

// Where Antigravity CLI keeps its conversations, and which one a terminal has: a folder each under
// `~/.gemini/antigravity-cli/brain/`. Each run of the program writes a log of its own, which says its process and every
// conversation it sends something to; that is how a terminal's conversation is found.

import { comparable, isSessionId } from "./found-session.js";
import { isRecord, parseRecord } from "./json.js";
import { lastLines } from "./last-lines.js";
import { descendsFrom } from "./process-tree.js";
import { remembered } from "./remembered.js";

/** @import { FindCache, FindHost, FoundSession } from "./found-session.js" */

const LOG = /^cli-\d+_\d+\.log$/u;
/** Logs looked at, newest first. Asking for the limits leaves one each time, so there are many. */
const LOGS = 600;
/** Of a log too long to be read whole. */
const LAST_LINES = 4000;
const PROCESS = /Starting language server process with pid (\d+)/u;
const CONVERSATION = /onversation ([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/gu;

/** @param {Pick<FindHost, "home">} host */
const home = (host) => `${host.home}/.gemini/antigravity-cli`;

/**
 * @param {FindHost} host
 * @param {string} id
 * @returns {Promise<string | undefined>} where a conversation's steps are
 */
export async function antigravityFile(host, id) {
  const path = `${home(host)}/brain/${id}/.system_generated/logs/transcript_full.jsonl`;
  return (await host.exists(path)) ? path : undefined;
}

/**
 * The process a log is of, which its first lines say and which never changes.
 * @param {FindHost} host
 * @param {FindCache} store
 * @param {string} name
 * @returns {Promise<number>} 0 while it does not say so
 */
function processOf(host, store, name) {
  return remembered(store, host.now(), `antigravity-log:${name}`, Number.POSITIVE_INFINITY, async () => {
    const path = `${home(host)}/log/${name}`;
    let text = await host.readText(path);
    if (text === null) {
      const read = await host.readLines(path, 1);
      text = read.kind === "lines" ? read.text : "";
    }
    return Number(PROCESS.exec(text)?.[1] ?? 0);
  });
}

/**
 * The conversation of a terminal that runs Antigravity.
 * @param {FindHost} host
 * @param {FindCache} store
 * @param {number} pid of its shell
 * @param {ReadonlyMap<number, number>} parents the process table
 * @returns {Promise<FoundSession | undefined>}
 */
export async function findAntigravitySession(host, store, pid, parents) {
  const names = (await host.listDir(`${home(host)}/log`))
    .filter((name) => LOG.test(name))
    .sort()
    .reverse();
  for (const name of names.slice(0, LOGS)) {
    const owner = await processOf(host, store, name);
    if (owner === 0) store.memo.delete(`antigravity-log:${name}`); // it has only just begun
    if (owner === 0 || !parents.has(owner) || !descendsFrom(owner, pid, parents)) continue;
    const path = `${home(host)}/log/${name}`;
    const log = (await host.readText(path)) ?? (await lastLines(host, path, LAST_LINES)).join("\n");
    const id = [...log.matchAll(CONVERSATION)].at(-1)?.[1];
    if (id === undefined) return { id: undefined, path: undefined, folder: null, name: null };
    const history = (await host.readText(`${home(host)}/history.jsonl`)) ?? "";
    const prompted = parseRecord(history.split("\n").findLast((line) => line.includes(id)) ?? "");
    const folder = isRecord(prompted) && typeof prompted.workspace === "string" ? prompted.workspace : null;
    return { id, path: await antigravityFile(host, id), folder, name: null };
  }
  return undefined;
}

/**
 * The conversation that was last gone on with in a folder, for a program that runs and whose log is not among those
 * looked at.
 * @param {FindHost} host
 * @param {string | null} folder
 * @returns {Promise<FoundSession | undefined>}
 */
export async function lastAntigravitySession(host, folder) {
  const last = parseRecord((await host.readText(`${home(host)}/cache/last_conversations.json`)) ?? "");
  const id = Object.entries(last ?? {}).find(([one]) => comparable(one) === comparable(folder ?? ""))?.[1];
  if (typeof id !== "string" || !isSessionId(id)) return undefined;
  return { id, path: await antigravityFile(host, id), folder, name: null };
}
