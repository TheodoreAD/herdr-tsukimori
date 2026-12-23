// What the status bar reads. It is on screen all the time, so it reads no session's file through: of Claude Code
// what a status line script saved, of another program the last lines of its file, and for all of them git's answer
// for the folder, the toolchains its project uses and the limits. All of it is kept in the same store as the
// panel's, so asking for one costs once however many ask.

import { parseSnapshot } from "../core/facts.js";
import { pyStr } from "../core/python.js";
import { lastStanding, savedStanding } from "../core/status-bar.js";
import { emptyState, newTurn } from "../core/turns.js";
import { lastLines } from "../shared/last-lines.js";
import { remembered } from "../shared/remembered.js";
import { sessionForPid } from "./claude-sessions.js";
import { runtimesAt, savedFolder, vcsAt } from "./facts.js";
import { limitsFlow } from "./limits.js";
import { programOf } from "./programs.js";

/** @import { ProgramLimits } from "../core/limits.js" */
/** @import { Standing } from "../core/status-bar.js" */
/** @import { Host } from "./host-type.js" */
/** @import { LimitsRequest } from "./limits.js" */
/** @import { Store } from "./store.js" */

/**
 * @typedef {object} TerminalRequest
 * @property {number} [pid] the pid of the focused terminal's shell, on this computer
 * @property {string} [program] the agent there, by Herdr's name: without one no session is looked for
 * @property {string | null} folder the terminal's own folder, null where git is not to be asked
 * @property {string} [title] the terminal's title
 */

/** @typedef {TerminalRequest & LimitsRequest} StatusRequest */

/** @typedef {{ standing: Standing, limits: ProgramLimits[] }} Status */

/** How long what the end of a session's file says is good for: two looks at it cost two reads. */
const STANDING_MS = 4000;
const STANDING_LINES = 60;
/** What is not said at every call, such as Codex's effort, is looked for further up, and seldom. */
const EFFORT_MS = 60_000;
const EFFORT_LINES = 800;

/**
 * The newest call to its model in another program's session.
 * @param {Host} host
 * @param {Store} store
 * @param {string} key
 * @param {import("./programs.js").Terminal} terminal
 * @returns {Promise<{ last: import("../core/types.js").LastCall | null, folder?: string }>}
 */
export async function newestCall(host, store, key, terminal) {
  const program = programOf(key);
  const found = await program?.find(host, store, terminal);
  if (program === undefined || found === undefined) return { last: null };
  const { transcript } = found;
  if (transcript === undefined) return { last: null, folder: found.folder };
  /** @param {number} count */
  const newest = async (count) => {
    const state = emptyState();
    state.turns.push(newTurn("", null, 0)); // the prompt is further up; a call without one is not kept
    program.reader.feed(state, await lastLines(host, transcript, count));
    return state.last;
  };
  const last = await newest(STANDING_LINES);
  if (last?.effort) return { last, folder: found.folder };
  const more = await remembered(store, host.now(), `effort:${transcript}`, EFFORT_MS, () => newest(EFFORT_LINES));
  const whole = last && more ? { ...last, effort: more.effort } : (last ?? more);
  return { last: whole, folder: found.folder };
}

/**
 * @param {Host} host
 * @param {Store} store
 * @param {StatusRequest} request
 * @returns {Promise<Status>}
 */
export async function statusFlow(host, store, request) {
  let folder = request.folder;
  /** @type {Standing} */
  let standing = {};
  if (request.program === "claude" && request.pid) {
    const record = await sessionForPid(host, store, request.pid);
    if (record !== undefined) {
      const said = parseSnapshot((await host.readText(`${savedFolder(host)}/${pyStr(record.sessionId)}.json`)) ?? "");
      standing = savedStanding(said);
      // Where the session works now, which may not be where its terminal was opened.
      const cwd = said.cwd || record.cwd;
      if (typeof cwd === "string" && cwd !== "") folder = cwd;
    }
  }
  if (request.program && request.program !== "claude" && request.pid) {
    const { pid, program, title, folder: shellFolder } = request;
    const running = await remembered(store, host.now(), `standing:${program}:${pid}`, STANDING_MS, () =>
      newestCall(host, store, program, { pid, title, folder: shellFolder }),
    );
    standing = lastStanding(running.last);
    folder = running.folder ?? folder;
  }
  const [vcs, runtimes] = folder
    ? await Promise.all([vcsAt(host, store, folder), runtimesAt(host, store, folder)])
    : [{}, {}];
  return { standing: { ...standing, ...vcs, ...runtimes }, limits: await limitsFlow(host, store, request) };
}
