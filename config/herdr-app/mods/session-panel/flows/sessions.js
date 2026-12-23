// The prompt timeline of one session, of whichever program runs it (flows/programs.js): found from a Herdr
// terminal's shell pid, or by its id, or by its file's path.

import { present, stampOf } from "../core/present.js";
import { FIRST_PROMPT } from "../core/session-events.js";
import { TranscriptGone } from "../shared/append-reader.js";
import { programOf } from "./programs.js";
import { loadSession } from "./transcripts.js";

/** @import { Json } from "../core/types.js" */
/** @import { Host } from "./host-type.js" */
/** @import { Found } from "./programs.js" */
/** @import { Store } from "./store.js" */

export const DEFAULT_LIMIT = 50;

/**
 * @typedef {object} SessionRequest
 * @property {string} [program] which program runs it, by Herdr's name; Claude Code when left out
 * @property {number} [pid] the pid of a Herdr terminal's shell
 * @property {string | null} [folder] the folder that shell is in, by which some programs' sessions are found
 * @property {string} [title] the terminal's title, for the same
 * @property {string} [id] a session id
 * @property {string} [transcript] a transcript file
 * @property {number} [limit] newest prompts to show, 0 for all
 * @property {string} [known] the stamp of the answer the caller already has
 */

/**
 * @param {Host} host
 * @param {Store} store
 * @param {SessionRequest} request
 * @returns {Promise<Json>} what the panel draws, or `{ error }`
 */
export async function sessionFlow(host, store, request) {
  const limit = request.limit ?? DEFAULT_LIMIT;
  const program = programOf(request.program);
  if (program === undefined) return { error: `The panel cannot read the sessions of ${request.program}.` };
  /** @type {Partial<Found>} */
  let found = {};
  if (request.pid) {
    const running = await program.find(host, store, { pid: request.pid, folder: request.folder, title: request.title });
    if (running === undefined) return { error: `no running ${program.name} session under that process` };
    found = running;
  } else if (request.id) {
    found.transcript = await program.locate(host, store, request.id);
  } else if (request.transcript) {
    found.transcript = request.transcript;
  }
  const { transcript } = found;
  if (transcript === undefined) return { error: "transcript not found" };
  let state;
  try {
    state = await loadSession(host, store, transcript, program.reader);
  } catch (error) {
    if (error instanceof TranscriptGone) return { error: "transcript not found" };
    throw error;
  }
  state.cwd ??= found.folder ?? null; // where the file does not say it
  const session = program.reader.id(transcript);
  const stamp = stampOf(state, session, limit);
  // Outside the stamp: git, the clock and the limits move while the transcript stands still.
  const facts = await program.facts(host, store, state, session);
  const body = request.known === stamp ? { unchanged: true } : present(state, limit, host.home);
  if ("title" in body) body.title ??= found.title ?? state.titles[FIRST_PROMPT] ?? null;
  return { session, status: found.status ?? null, stamp, facts, ...body };
}
