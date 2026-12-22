// The subagents that run now in each agent's session. One that has ended is read once and never again. One
// without an end is running if it began after its session's process did; an older one went down with an
// earlier process, before its end could be written.

import { beganAt, META, subagentOf } from "../core/subagents.js";
import { findTranscript } from "../shared/claude-files.js";

/** @import { Subagent } from "../core/subagents.js" */
/** @import { ClaudeSession } from "../shared/process-tree.js" */
/** @import { Host } from "./host-type.js" */

/** @typedef {Subagent & { at: number }} Running `at` is when it began, epoch milliseconds */

/** How often the beginning of a transcript is asked for, a program each time, before it counts as ended. */
export const TRIES = 3;

/** @param {Host} host */
export function createSubagents(host) {
  /** @type {Map<string, string>} the folder of each session's subagents */
  const folders = new Map();
  /** @type {Set<string>} the files of the subagents that have ended */
  const ended = new Set();
  /** @type {Map<string, number>} when each of the others began, epoch milliseconds, by its file */
  const begun = new Map();
  /** @type {Map<string, number>} how often a transcript was asked for its beginning in vain */
  const tries = new Map();

  /**
   * @param {string} sessionId
   * @returns {Promise<string | undefined>} undefined until the session has a transcript
   */
  async function folderOf(sessionId) {
    const kept = folders.get(sessionId);
    if (kept !== undefined) return kept;
    const transcript = await findTranscript(host, sessionId);
    if (transcript === undefined) return undefined;
    const folder = `${transcript.slice(0, -".jsonl".length)}/subagents`;
    folders.set(sessionId, folder);
    return folder;
  }

  /**
   * @param {string} base its file, without an ending
   * @returns {Promise<number | undefined>} undefined while its transcript has no first record yet
   */
  async function beginningOf(base) {
    const kept = begun.get(base);
    if (kept !== undefined) return kept;
    const read = await host.readLines(`${base}.jsonl`, 1);
    const at = read.kind === "lines" ? beganAt(read.text) : undefined;
    if (at !== undefined) begun.set(base, at);
    else {
      const asked = (tries.get(base) ?? 0) + 1;
      tries.set(base, asked);
      if (asked >= TRIES) ended.add(base);
    }
    return at;
  }

  /**
   * @param {ClaudeSession} session
   * @returns {Promise<Running[]>} the first to begin first
   */
  async function runningIn(session) {
    const folder = await folderOf(session.sessionId);
    if (folder === undefined) return [];
    /** @type {Running[]} */
    const running = [];
    for (const name of await host.listDir(folder)) {
      if (!name.endsWith(META)) continue;
      const id = name.slice(0, -META.length);
      const base = `${folder}/${id}`;
      if (ended.has(base)) continue;
      const { finished, subagent } = subagentOf(id, (await host.readText(`${folder}/${name}`)) ?? "");
      const at = finished ? undefined : await beginningOf(base);
      if (finished || (at !== undefined && at < (session.startedAt ?? 0))) ended.add(base);
      else if (at !== undefined) running.push({ ...subagent, at });
    }
    return running.sort((a, b) => a.at - b.at);
  }

  return {
    /**
     * @param {ReadonlyMap<string, ClaudeSession>} sessions by terminal address
     * @returns {Promise<Record<string, Running[]>>} by address; a session that runs none is left out
     */
    async read(sessions) {
      /** @type {Record<string, Running[]>} */
      const all = {};
      for (const [address, session] of sessions) {
        const running = await runningIn(session);
        if (running.length > 0) all[address] = running;
      }
      return all;
    },
  };
}
