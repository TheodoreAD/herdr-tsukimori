// Where OpenAI Codex keeps its sessions: a file for each thread, a subagent's too, in a folder for the day it began.

/** @import { Host } from "./host-type.js" */
/** @import { Store } from "./store.js" */

const DAY_MS = 86_400_000;
const NAME = /^rollout-.*-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.jsonl$/u;

/** @param {Host} host */
const sessionsFolder = (host) => `${host.home}/.codex/sessions`;

/** @param {string} path @returns {string} the thread's id, empty for a file that is no session's */
export const threadOf = (path) => NAME.exec(path.split("/").at(-1) ?? "")?.[1] ?? "";

/** @param {string} id @returns {number} when a thread began, epoch milliseconds: its id says so (a UUID version 7) */
export const beganAt = (id) => Number.parseInt(id.replaceAll("-", "").slice(0, 12), 16);

/**
 * Codex's newest session files, from the names of its folders (`sessions/2026/12/21/rollout-<time>-<id>.jsonl`).
 * @param {Host} host
 * @param {number} count
 * @returns {Promise<string[]>}
 */
export async function newestCodexFiles(host, count) {
  /** @type {string[]} */
  const files = [];
  /** @param {string} folder @param {number} depth */
  const walk = async (folder, depth) => {
    const names = (await host.listDir(folder)).sort().reverse();
    for (const name of names) {
      if (files.length >= count) return;
      if (depth === 3) {
        if (name.startsWith("rollout-") && name.endsWith(".jsonl")) files.push(`${folder}/${name}`);
      } else if (/^\d+$/u.test(name)) await walk(`${folder}/${name}`, depth + 1);
    }
  };
  await walk(sessionsFolder(host), 0);
  return files;
}

/**
 * A thread's file, from its id alone.
 * @param {Host} host
 * @param {Store} store
 * @param {string} id
 * @returns {Promise<string | undefined>}
 */
export async function codexFile(host, store, id) {
  const kept = store.transcripts.get(id);
  if (kept !== undefined && (await host.exists(kept))) return kept;
  store.transcripts.delete(id);
  const began = beganAt(id);
  if (!Number.isFinite(began)) return undefined;
  // The folder is the day where Codex ran, which is a day off the id's near midnight.
  for (const days of [0, -1, 1]) {
    const day = new Date(began + days * DAY_MS);
    const two = (/** @type {number} */ value) => String(value).padStart(2, "0");
    const folder = `${sessionsFolder(host)}/${day.getUTCFullYear()}/${two(day.getUTCMonth() + 1)}/${two(day.getUTCDate())}`;
    const name = (await host.listDir(folder)).find((one) => threadOf(one) === id);
    if (name === undefined) continue;
    store.transcripts.set(id, `${folder}/${name}`);
    return `${folder}/${name}`;
  }
  return undefined;
}
