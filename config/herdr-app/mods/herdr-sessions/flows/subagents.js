// The subagents that run now in each agent's session. Every one's `.meta.json` is read each time, because an
// end is not for good: one that is sent another message runs again, and Claude Code takes the mark of its end
// out. Read together they are cheap (228 took 11 ms in Herdr). One without an end is running if it began after
// its session's process did, or was seen ended before; any other older one went down with an earlier process,
// before its end could be written. One that the user or its session stopped gets no mark either: the end of its
// transcript says so, which is looked at now and then.

import { wasStopped } from "../core/closing.js";
import { beganAt, META, subagentOf } from "../core/subagents.js";
import { findTranscript } from "../shared/claude-files.js";
import { tailOf } from "./tail.js";

/** @import { Subagent } from "../core/subagents.js" */
/** @import { ClaudeSession } from "../shared/process-tree.js" */
/** @import { Host } from "./host-type.js" */

/** @typedef {Subagent & { at: number }} Running `at` is when it began, epoch milliseconds */

/** How often the beginning of a transcript is asked for, a program each time, before it is given up. */
export const TRIES = 3;
/** How often the end of a running one's transcript is looked at: two programs each time. */
export const END_MS = 15_000;
/** The same for one that was stopped, which can be sent on. */
export const STOPPED_MS = 60_000;
/** A few small records can follow the one that says it was stopped. */
const END_LINES = 20;

/** @param {Host} host */
export function createSubagents(host) {
  /** @type {Map<string, string>} the folder of each session's subagents */
  const folders = new Map();
  /** @type {Set<string>} the files of the subagents that were seen ended, though they may run again */
  const ended = new Set();
  /** @type {Map<string, number>} when each that was without an end began, epoch milliseconds, by its file */
  const begun = new Map();
  /** @type {Map<string, number>} how often a transcript was asked for its beginning in vain */
  const tries = new Map();
  /** @type {Map<string, { at: number, stopped: boolean }>} when the end of each was looked at, and what it said */
  const ends = new Map();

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
   * @returns {Promise<number | undefined>} undefined while its transcript has no first record, or never had
   */
  async function beginningOf(base) {
    const kept = begun.get(base);
    const asked = tries.get(base) ?? 0;
    if (kept !== undefined || asked >= TRIES) return kept;
    const read = await host.readLines(`${base}.jsonl`, 1);
    const at = read.kind === "lines" ? beganAt(read.text) : undefined;
    if (at !== undefined) begun.set(base, at);
    else tries.set(base, asked + 1);
    return at;
  }

  /**
   * @param {string} base its file, without an ending
   * @returns {Promise<boolean>} whether it was stopped, and not sent on since
   */
  async function isStopped(base) {
    const kept = ends.get(base);
    if (kept !== undefined && host.now() - kept.at < (kept.stopped ? STOPPED_MS : END_MS)) return kept.stopped;
    const at = host.now();
    const stopped = wasStopped(await tailOf(host, `${base}.jsonl`, END_LINES));
    ends.set(base, { at, stopped });
    return stopped;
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
    const names = (await host.listDir(folder)).filter((name) => name.endsWith(META));
    const texts = await Promise.all(names.map((name) => host.readText(`${folder}/${name}`)));
    for (const [index, name] of names.entries()) {
      const id = name.slice(0, -META.length);
      const base = `${folder}/${id}`;
      const { finished, subagent } = subagentOf(id, texts[index] ?? "");
      if (finished) {
        ended.add(base);
        continue;
      }
      const at = await beginningOf(base);
      if (at === undefined || !(ended.has(base) || at >= (session.startedAt ?? 0))) continue;
      if (!(await isStopped(base))) running.push({ ...subagent, at });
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
