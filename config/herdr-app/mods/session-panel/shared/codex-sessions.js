// Copy of shared/codex-sessions.js: edit the source, then run `inv herdr.sync-shared`

// Where OpenAI Codex keeps its sessions, and which one a terminal has. A session is a file for each thread, a subagent's
// too, in a folder for the day it began.
//
// Nothing Codex writes says which process has a session open: on this version a program in the background, shared by all
// terminals, writes the files. So a terminal's session is the one of its folder that was used last, by the prompts in
// `history.jsonl` and the times the sessions began. Two in one folder cannot be told apart.
// Herdr learns a shell's folder at its prompt, so after `cd there; codex` on one line it still names the old one; then
// the folder's name in the terminal's title, which Codex puts there, says which it is.

import { DataError, HostError } from "./errors.js";
import { comparable } from "./found-session.js";
import { isRecord, parseRecord } from "./json.js";
import { lastLines } from "./last-lines.js";
import { remembered } from "./remembered.js";

/** @import { FindCache, FindHost, FoundSession } from "./found-session.js" */

/**
 * @typedef {object} Limits which sessions a terminal can have
 * @property {number} [since] none that was last used before this, epoch milliseconds
 * @property {ReadonlySet<string>} [taken] the ids of those that other terminals have
 */

/** How many sessions are looked at: the newest by name, and the last prompts of any. */
const NEWEST_FILES = 12;
const LAST_PROMPTS = 200;
const LOOKED_AT = 24;
const LAST_NAMES = 400;

const DAY_MS = 86_400_000;
const NAME = /^rollout-.*-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.jsonl$/u;

/** @param {FindHost} host */
const sessionsFolder = (host) => `${host.home}/.codex/sessions`;

/** @param {string} path @returns {string} the thread's id, empty for a file that is no session's */
export const threadOf = (path) => NAME.exec(path.split("/").at(-1) ?? "")?.[1] ?? "";

/** @param {string} id @returns {number} when a thread began, epoch milliseconds: its id says so (a UUID version 7) */
export const beganAt = (id) => Number.parseInt(id.replaceAll("-", "").slice(0, 12), 16);

/**
 * Codex's newest session files, from the names of its folders (`sessions/2026/12/21/rollout-<time>-<id>.jsonl`).
 * @param {FindHost} host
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
 * @param {FindHost} host
 * @param {FindCache} store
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

/**
 * The folder's name in a title, without the mark in front of it that says Codex is at work.
 * @param {string | null | undefined} title
 */
const titled = (title) =>
  (title ?? "")
    .replace(/^[^\p{L}\p{N}._-]+/u, "")
    .trim()
    .toLowerCase();

/**
 * The newest rows of a file that only grows, whole when it is small, which costs no program.
 * @param {FindHost} host
 * @param {string} name
 * @param {number} count
 * @returns {Promise<Record<string, unknown>[]>}
 */
async function newestRows(host, name, count) {
  const path = `${host.home}/.codex/${name}`;
  const text = await host.readText(path);
  const lines = text === null ? await lastLines(host, path, count) : text.split("\n").slice(-count - 1);
  return lines.map(parseRecord).filter((row) => row !== null);
}

/**
 * What a session's first line says, which never changes.
 * @param {FindHost} host
 * @param {FindCache} store
 * @param {string} path
 * @returns {Promise<{ cwd: string, own: boolean, typed: boolean }>} its folder, whether it is no subagent's, and
 *   whether somebody types in it (`codex exec` is a command's)
 */
function aboutSession(host, store, path) {
  return remembered(store, host.now(), `codex-about:${path}`, Number.POSITIVE_INFINITY, async () => {
    const read = await host.readLines(path, 1);
    if (read.kind !== "lines") throw new DataError(`${path} has no first line yet`);
    const payload = parseRecord(read.text.split("\n")[0] ?? "")?.payload;
    const meta = isRecord(payload) ? payload : {};
    const own = !meta.parent_thread_id && typeof meta.source === "string";
    return { cwd: String(meta.cwd ?? ""), own, typed: meta.source !== "exec" };
  });
}

/**
 * @param {FindHost} host
 * @param {FindCache} store
 * @param {(folder: string) => boolean} isThere whether a session's folder is the terminal's
 * @param {Limits} limits
 * @returns {Promise<FoundSession | undefined>}
 */
async function newestThere(host, store, isThere, { since = 0, taken }) {
  /** @type {Map<string, number>} */
  const used = new Map();
  for (const path of await newestCodexFiles(host, NEWEST_FILES)) {
    const id = threadOf(path);
    if (id === "") continue;
    used.set(id, beganAt(id));
    store.transcripts.set(id, path);
  }
  for (const { session_id: id, ts } of await newestRows(host, "history.jsonl", LAST_PROMPTS)) {
    if (typeof id === "string" && typeof ts === "number") used.set(id, Math.max(used.get(id) ?? 0, ts * 1000));
  }
  /** @type {{ id: string, cwd: string } | undefined} */
  let ran;
  /** @type {{ id: string, cwd: string } | undefined} */
  let typed;
  for (const [id, at] of [...used].sort(([, a], [, b]) => b - a).slice(0, LOOKED_AT)) {
    if (at < since) break;
    if (taken?.has(id)) continue;
    const path = await codexFile(host, store, id);
    if (path === undefined) continue;
    let about;
    try {
      about = await aboutSession(host, store, path);
    } catch (error) {
      if (error instanceof DataError || error instanceof HostError) continue;
      throw error;
    }
    if (!about.own || !isThere(comparable(about.cwd))) continue;
    if (about.typed) {
      typed = { id, cwd: about.cwd };
      break;
    }
    ran ??= { id, cwd: about.cwd };
  }
  const newest = typed ?? ran;
  if (newest === undefined) return undefined;
  const { id, cwd } = newest;
  const name = (await newestRows(host, "session_index.jsonl", LAST_NAMES)).findLast(
    (one) => one.id === id,
  )?.thread_name;
  return {
    id,
    path: await codexFile(host, store, id),
    folder: cwd === "" ? null : cwd,
    name: typeof name === "string" && name !== "" ? name : null,
  };
}

/**
 * The session of a terminal that runs Codex.
 * @param {FindHost} host
 * @param {FindCache} store
 * @param {{ folder?: string | null, title?: string | null }} terminal the folder its shell is in, and its title
 * @param {Limits} [limits]
 * @returns {Promise<FoundSession | undefined>}
 */
export async function findCodexSession(host, store, { folder, title }, limits = {}) {
  const here = comparable(folder ?? "");
  const name = titled(title);
  const found = here === "" ? undefined : await newestThere(host, store, (one) => one === here, limits);
  if (found !== undefined || name === "") return found;
  return newestThere(host, store, (one) => one.split("/").at(-1)?.toLowerCase() === name, limits);
}
