// Which session of Codex, Copilot, Antigravity or Cursor each terminal has. Herdr says which program runs in a terminal; which
// session that is, each program's own files say (shared/codex-sessions.js and its siblings).

import { isOtherProgram, OTHER_PROGRAMS, resumedWith } from "../core/other-programs.js";
import { antigravityFile, findAntigravitySession, lastAntigravitySession } from "../shared/antigravity-sessions.js";
import { codexFile, findCodexSession } from "../shared/codex-sessions.js";
import { copilotFile, findCopilotSession } from "../shared/copilot-sessions.js";
import { cursorFile, findCursorSession } from "../shared/cursor-sessions.js";

/** @import { OtherProgram, OtherSession } from "../core/other-programs.js" */
/** @import { Terminal } from "../core/snapshot.js" */
/** @import { FindCache, FindHost, FoundSession } from "../shared/found-session.js" */
/** @import { Host } from "./host-type.js" */

/** @typedef {ReturnType<typeof createOtherAgents>} OtherAgents */
/** @typedef {{ sessions: Map<string, OtherSession>, problems: string[] }} OthersFound by the terminal's address, and what
 *   could not be read, a line for each program */

/** @param {Terminal} terminal @returns {string | null} */
const folderOf = (terminal) => (terminal.foreground?.cwd || terminal.cwd) ?? null;

/** @param {Host} host */
export function createOtherAgents(host) {
  /** @type {FindHost} a file that cannot be read is, for the finders, one that is not there */
  const files = { ...host, readText: (path) => host.readText(path).catch(/** @returns {null} */ () => null) };
  /** @type {FindCache} */
  const cache = { memo: new Map(), transcripts: new Map() };

  /**
   * @param {OtherProgram} program
   * @param {Terminal} terminal
   * @param {ReadonlyMap<number, number>} parents
   * @param {ReadonlySet<string>} taken
   * @returns {Promise<FoundSession | undefined>}
   */
  async function find(program, terminal, parents, taken) {
    const pid = Number(terminal.pid);
    if (program === "copilot") return findCopilotSession(files, pid, parents);
    if (program === "cursor") return findCursorSession(files, pid, parents);
    if (program === "antigravity") {
      const found = await findAntigravitySession(files, cache, pid, parents);
      return found ?? lastAntigravitySession(files, folderOf(terminal));
    }
    const where = { folder: folderOf(terminal), title: terminal.title };
    return findCodexSession(files, cache, where, { since: terminal.created_ms ?? 0, taken });
  }

  /**
   * @param {OtherSession} one
   * @returns {Promise<string | undefined>} its file, while it is there
   */
  async function fileOf({ program, session }) {
    if (program === "codex") return codexFile(files, cache, session);
    if (program === "copilot") return copilotFile(files, session);
    if (program === "cursor") return cursorFile(files, session);
    return antigravityFile(files, session);
  }

  return {
    fileOf,

    /**
     * @param {readonly Terminal[]} terminals
     * @param {ReadonlyMap<number, number>} parents the process table
     * @returns {Promise<OthersFound>}
     */
    async read(terminals, parents) {
      /** @type {OthersFound} */
      const all = { sessions: new Map(), problems: [] };
      const running = terminals.filter((one) => one.state === "live" && one.pid && isOtherProgram(one.status?.app));
      /** @type {Set<string>} */
      const taken = new Set();
      // Codex does not say which process has a session. One that an earlier restore started a terminal with is that
      // terminal's. The rest is by last use, the newest terminal first: it can have the fewest.
      for (const terminal of running) {
        if (terminal.status?.app !== "codex") continue;
        const id = resumedWith(terminal.argv, "codex");
        if (id === undefined) continue;
        taken.add(id);
        all.sessions.set(terminal.address, { program: "codex", session: id, cwd: folderOf(terminal) });
      }
      for (const terminal of running.sort((a, b) => (b.created_ms ?? 0) - (a.created_ms ?? 0))) {
        const program = terminal.status?.app;
        if (!isOtherProgram(program) || all.sessions.has(terminal.address)) continue;
        try {
          const found = await find(program, terminal, parents, taken);
          const session = found === undefined ? resumedWith(terminal.argv, program) : found.id;
          if (session === undefined || taken.has(session)) continue;
          taken.add(session);
          all.sessions.set(terminal.address, { program, session, cwd: found?.folder ?? folderOf(terminal) });
        } catch (error) {
          // Whatever is wrong with another program's files, the spaces and the other sessions are still saved.
          const why = error instanceof Error ? error.message : String(error);
          all.problems.push(`${OTHER_PROGRAMS[program].name}'s sessions could not be read: ${why}`);
        }
      }
      return all;
    },

    /**
     * @param {readonly OtherSession[]} sessions
     * @returns {Promise<Set<string>>} the ids of those that can be gone on with: their file is still there
     */
    async existing(sessions) {
      /** @type {Set<string>} */
      const found = new Set();
      for (const one of sessions) if ((await fileOf(one)) !== undefined) found.add(one.session);
      return found;
    },
  };
}
