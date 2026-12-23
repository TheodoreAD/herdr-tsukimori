// Which Claude Code session runs in a terminal, and where its transcript is. A session is found from a Herdr
// terminal's shell pid through the process tree, from Claude Code's own record of each session that runs. A
// terminal that shows a background session (`claude attach <id>`) has only the attach process under it, so there
// the session is the one whose record has that id.

import { pyStr } from "../core/python.js";
import { findTranscript, runningClaudeSessions } from "../shared/claude-files.js";
import { isRecord } from "../shared/json.js";
import { sessionUnder } from "../shared/process-tree.js";
import { remembered } from "../shared/remembered.js";

/** @import { Json } from "../core/types.js" */
/** @import { ProcessTable } from "../shared/os-types.js" */
/** @import { Host } from "./host-type.js" */
/** @import { Store } from "./store.js" */

/** How long which session runs under a terminal is believed without looking at the process table again. */
export const PID_MS = 60_000;
/** How long one look at the process table answers others that ask, so the panel and the bar list once. */
export const TABLE_MS = 2000;

/**
 * @param {Host} host
 * @param {Store} store
 * @returns {Promise<ProcessTable>}
 */
export function processesAt(host, store) {
  return remembered(store, host.now(), "processes", TABLE_MS, () => host.processTable());
}

/**
 * @param {Host} host
 * @param {Store} store
 * @param {string} sessionId
 * @returns {Promise<string | undefined>} where its transcript is
 */
export async function transcriptOf(host, store, sessionId) {
  const kept = store.transcripts.get(sessionId);
  if (kept !== undefined && (await host.exists(kept))) return kept;
  store.transcripts.delete(sessionId);
  const found = await findTranscript(host, sessionId);
  if (found !== undefined) store.transcripts.set(sessionId, found);
  return found;
}

/**
 * The most recently updated running session whose process runs under `pid`, else the one a `claude
 * attach` under it shows. Which one that is only changes when a session starts or ends, so the process
 * table is not read at every poll: what is kept is the session's record, which is read again for its
 * status.
 * @param {Host} host
 * @param {Store} store
 * @param {number} pid
 * @returns {Promise<Json | undefined>}
 */
export async function sessionForPid(host, store, pid) {
  const now = host.now();
  const kept = store.pids.get(pid);
  if (kept !== undefined && now - kept.at < PID_MS) {
    const text = await host.readText(`${host.home}/.claude/sessions/${kept.recordPid}.json`);
    try {
      const record = text === null ? null : JSON.parse(text);
      if (isRecord(record) && record.sessionId === kept.sessionId) return record;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  store.pids.delete(pid);
  const table = await remembered(store, now, "sessions", TABLE_MS, async () =>
    runningClaudeSessions(host, await processesAt(host, store)),
  );
  const { sessions, parents, attached } = table;
  const best = sessionUnder(sessions, pid, parents, attached);
  if (best === undefined) return undefined;
  store.pids.set(pid, { recordPid: pyStr(best.pid), sessionId: pyStr(best.sessionId), at: now });
  return { ...best };
}
