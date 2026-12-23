// The questions sessions ended their turns with. The end of a transcript is read once for each turn that ends,
// which takes two calls of `hc`, or two programs for a transcript over 64 MB.

import { closingOf, questionInReply } from "../core/closing.js";
import { findTranscript } from "../shared/claude-files.js";
import { HostError } from "../shared/errors.js";
import { completeLines } from "../shared/hc-file.js";

/** @import { ReplyQuestion } from "../core/closing.js" */
/** @import { ClaudeSession } from "../shared/process-tree.js" */
/** @import { Host } from "./host-type.js" */

/** How long after a turn ends its transcript is believed to be written. */
export const SETTLE_MS = 2_000;
/** How many transcripts are read in one look: after a start, every session is new. */
export const LOOKS = 3;
/** How often one is read when its last record is not a reply, which may not be written yet. */
export const TRIES = 3;
/** Claude Code notes some dozens of small records after a reply. */
export const TAIL_LINES = 200;
export const TAIL_BYTES = 400_000;
/** More lines than any file has: the answer says how many there are. */
const PAST_ANY = 2_000_000_000;

/** @typedef {{ rest: number, tries: number, read: boolean, asked: ReplyQuestion | null }} Known of a session's last turn */

/**
 * @param {Host} host
 * @param {string} path
 * @returns {Promise<string[]>} the last lines of a file; none when it is gone
 */
async function tailOf(host, path) {
  const end = await host.readLines(path, PAST_ANY);
  if (end.kind === "missing" || end.kind === "failed") return [];
  if (end.kind === "past-end") {
    const rest = await host.readLines(path, Math.max(1, end.total - TAIL_LINES + 1));
    if (rest.kind === "lines" && rest.last >= rest.total) return completeLines(rest.text).lines;
  }
  // Too big for `hc`, or a line in it is: the bytes at its end. The first line of them is cut.
  const stat = await host.statFile(path);
  if (stat === undefined) return [];
  const text = await host.readFrom(path, Math.max(0, stat.size - TAIL_BYTES), TAIL_BYTES);
  return completeLines(text).lines;
}

/** @param {Host} host */
export function createClosings(host) {
  /** @type {Map<string, Known>} by session id */
  let known = new Map();

  /** @param {string} sessionId @param {Known} one changed in place */
  async function look(sessionId, one) {
    one.tries += 1;
    try {
      const path = await findTranscript(host, sessionId);
      const closing = path === undefined ? null : closingOf(await tailOf(host, path));
      if (closing === null) return;
      one.read = true;
      one.asked = questionInReply(closing);
    } catch (error) {
      if (!(error instanceof HostError)) throw error; // the next look tries again
    }
  }

  return {
    /**
     * @param {ReadonlyMap<string, ClaudeSession>} sessions by terminal address
     * @param {ReadonlyMap<string, number>} resting the agents whose turn has ended, each with what stays the same
     *   until the next one does
     * @returns {Promise<Map<string, ReplyQuestion>>} by address
     */
    async read(sessions, resting) {
      /** @type {Map<string, Known>} */
      const now = new Map();
      /** @type {Map<string, ReplyQuestion>} */
      const asked = new Map();
      let looks = 0;
      for (const [address, { sessionId }] of sessions) {
        const rest = resting.get(address);
        if (rest === undefined) continue;
        const before = known.get(sessionId);
        const one = before?.rest === rest ? before : { rest, tries: 0, read: false, asked: null };
        now.set(sessionId, one);
        if (!one.read && one.tries < TRIES && looks < LOOKS && host.now() - rest >= SETTLE_MS) {
          looks += 1;
          await look(sessionId, one);
        }
        if (one.asked !== null) asked.set(address, one.asked);
      }
      known = now;
      return asked;
    },
  };
}
