// What the status bar reads. It is on screen all the time, so it reads no transcript: the session under the
// terminal (from Claude Code's record of it), what a status line script saved of it, git's answer for its
// folder, the toolchains its project uses and the newest limits any session saved. The session, git's answer and the limits are kept in the
// same store as the panel's, so asking for one costs once however many ask.

import { parseSnapshot } from "../core/facts.js";
import { pyStr } from "../core/python.js";
import { savedStanding } from "../core/status-bar.js";
import { runtimesAt, savedFolder, vcsAt } from "./facts.js";
import { limitsFlow } from "./limits.js";
import { sessionForPid } from "./sessions.js";

/** @import { ProgramLimits } from "../core/limits.js" */
/** @import { Standing } from "../core/status-bar.js" */
/** @import { Host } from "./host-type.js" */
/** @import { LimitsRequest } from "./limits.js" */
/** @import { Store } from "./store.js" */

/**
 * @typedef {object} TerminalRequest
 * @property {number} [pid] the pid of the focused terminal's shell, on this computer
 * @property {boolean} claude whether Claude Code is the agent there: without it no session is looked for
 * @property {string | null} folder the terminal's own folder, null where git is not to be asked
 */

/** @typedef {TerminalRequest & LimitsRequest} StatusRequest */

/** @typedef {{ standing: Standing, limits: ProgramLimits[] }} Status */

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
  if (request.claude && request.pid) {
    const record = await sessionForPid(host, store, request.pid);
    if (record !== undefined) {
      const said = parseSnapshot((await host.readText(`${savedFolder(host)}/${pyStr(record.sessionId)}.json`)) ?? "");
      standing = savedStanding(said);
      // Where the session works now, which may not be where its terminal was opened.
      const cwd = said.cwd || record.cwd;
      if (typeof cwd === "string" && cwd !== "") folder = cwd;
    }
  }
  const [vcs, runtimes] = folder
    ? await Promise.all([vcsAt(host, store, folder), runtimesAt(host, store, folder)])
    : [{}, {}];
  return { standing: { ...standing, ...vcs, ...runtimes }, limits: await limitsFlow(host, store, request) };
}
