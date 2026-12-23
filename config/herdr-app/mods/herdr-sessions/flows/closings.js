// The questions sessions ended their turns with. The end of a transcript is read once for each turn that ends,
// which takes two calls of `hc`, or two programs for a transcript over 64 MB.

import { closingOf, questionInReply } from "../core/closing.js";
import { findTranscript } from "../shared/claude-files.js";
import { HostError } from "../shared/errors.js";
import { tailOf } from "./tail.js";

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

/** @typedef {{ rest: number, tries: number, read: boolean, asked: ReplyQuestion | null }} Known of a session's last turn */

/** @param {Host} host */
export function createClosings(host) {
  /** @type {Map<string, Known>} by session id */
  let known = new Map();

  /** @param {string} sessionId @param {Known} one changed in place */
  async function look(sessionId, one) {
    one.tries += 1;
    try {
      const path = await findTranscript(host, sessionId);
      const closing = path === undefined ? null : closingOf(await tailOf(host, path, TAIL_LINES));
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
