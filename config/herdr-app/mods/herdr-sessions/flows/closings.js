// The questions sessions ended their turns with. The end of a transcript is read once for each turn that ends,
// which takes two calls of `hc`, or two programs for a transcript over 64 MB.

import { closingOf, questionInReply } from "../core/closing.js";
import { otherClosingOf } from "../core/other-closing.js";
import { isOtherProgram } from "../core/other-programs.js";
import { findTranscript } from "../shared/claude-files.js";
import { HostError } from "../shared/errors.js";
import { createOtherAgents } from "./other-agents.js";
import { tailOf } from "./tail.js";

/** @import { Closing, ReplyQuestion } from "../core/closing.js" */
/** @import { OtherSession } from "../core/other-programs.js" */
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

/** @param {Host} host @param {Pick<ReturnType<typeof createOtherAgents>, "fileOf">} [others] */
export function createClosings(host, others = createOtherAgents(host)) {
  /** @type {Map<string, Known>} by session id */
  let known = new Map();

  /** @param {string} sessionId @returns {Promise<Closing | null>} */
  async function claudeClosing(sessionId) {
    const path = await findTranscript(host, sessionId);
    return path === undefined ? null : closingOf(await tailOf(host, path, TAIL_LINES));
  }

  /** @param {OtherSession} session @returns {Promise<Closing | null>} */
  async function otherClosing(session) {
    const path = await others.fileOf(session);
    if (path === undefined || !isOtherProgram(session.program)) return null;
    return otherClosingOf(session.program, await tailOf(host, path, TAIL_LINES));
  }

  /** @param {() => Promise<Closing | null>} read @param {Known} one changed in place */
  async function look(read, one) {
    one.tries += 1;
    try {
      const closing = await read();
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
     * @param {ReadonlyMap<string, OtherSession>} [ofOthers] the sessions of other programs, by terminal address
     * @returns {Promise<Map<string, ReplyQuestion>>} by address
     */
    async read(sessions, resting, ofOthers = new Map()) {
      /** @type {{ address: string, sessionId: string, closing: () => Promise<Closing | null> }[]} */
      const all = [];
      for (const [address, { sessionId }] of sessions) {
        all.push({ address, sessionId, closing: () => claudeClosing(sessionId) });
      }
      for (const [address, one] of ofOthers) {
        all.push({ address, sessionId: one.session, closing: () => otherClosing(one) });
      }
      /** @type {Map<string, Known>} */
      const now = new Map();
      /** @type {Map<string, ReplyQuestion>} */
      const asked = new Map();
      let looks = 0;
      for (const { address, sessionId, closing } of all) {
        const rest = resting.get(address);
        if (rest === undefined) continue;
        const before = known.get(sessionId);
        const one = before?.rest === rest ? before : { rest, tries: 0, read: false, asked: null };
        now.set(sessionId, one);
        if (!one.read && one.tries < TRIES && looks < LOOKS && host.now() - rest >= SETTLE_MS) {
          looks += 1;
          await look(closing, one);
        }
        if (one.asked !== null) asked.set(address, one.asked);
      }
      known = now;
      return asked;
    },
  };
}
