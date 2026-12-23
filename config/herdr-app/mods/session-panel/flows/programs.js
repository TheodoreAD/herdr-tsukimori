// The programs whose sessions the panel can show. What differs from one to the next is here and in core/readers/:
// how a session is found, how its file is read, and what else is known of it. The rest, from the reading in pieces
// and the cache to the views, asks for a Program and never which one it is.

import { readCalls } from "../core/call-details.js";
import { pyStr } from "../core/python.js";
import { isRecord } from "../shared/json.js";
import { antigravity } from "./antigravity.js";
import { sessionForPid, transcriptOf } from "./claude-sessions.js";
import { codex } from "./codex.js";
import { copilot } from "./copilot.js";
import { cursor } from "./cursor.js";
import { readFacts } from "./facts.js";
import { CLAUDE_READER } from "./transcripts.js";

/** @import { Json, SessionState } from "../core/types.js" */
/** @import { Host } from "./host-type.js" */
/** @import { Store } from "./store.js" */
/** @import { TranscriptReader } from "./transcripts.js" */

/**
 * A session that runs in a terminal.
 * @typedef {object} Found
 * @property {string | undefined} transcript its file, undefined when it has none yet
 * @property {string} [folder] where it works, as far as is known without reading the file
 * @property {unknown} [status] what the program itself says it is doing
 * @property {string | null} [title] its name, where the file does not hold it
 */

/** @typedef {{ pid: number, folder?: string | null, title?: string }} Terminal its shell's process, the folder that is
 *   in, and what the program there calls the terminal */

/**
 * @typedef {object} Program
 * @property {string} name for people
 * @property {(host: Host, store: Store, terminal: Terminal) => Promise<Found | undefined>} find the session that
 *   runs in a terminal
 * @property {(host: Host, store: Store, id: string) => Promise<string | undefined>} locate where its file is
 * @property {TranscriptReader} reader
 * @property {() => CallReader} calls a fresh reader of calls in full, for one file
 * @property {(host: Host, store: Store, state: SessionState, session: string) => Promise<Json>} facts
 */

/** @typedef {(lines: readonly string[], wanted: readonly string[], full: boolean, found: Record<string, Json>) => void} CallReader */

/** @type {Program} */
const claude = {
  name: "Claude Code",
  find: async (host, store, { pid }) => {
    const record = await sessionForPid(host, store, pid);
    if (record === undefined) return undefined;
    return {
      transcript: await transcriptOf(host, store, pyStr(record.sessionId)),
      status: isRecord(record) ? record.status : null,
    };
  },
  locate: transcriptOf,
  reader: CLAUDE_READER,
  calls: () => readCalls,
  facts: readFacts,
};

/** @type {Record<string, Program>} by Herdr's own name of the program */
const PROGRAMS = { claude, codex, copilot, antigravity, cursor };

/**
 * @param {string} [key]
 * @returns {Program | undefined} nothing for a program whose sessions cannot be read
 */
export function programOf(key = "claude") {
  return Object.hasOwn(PROGRAMS, key) ? PROGRAMS[key] : undefined;
}
