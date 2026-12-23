// The agent programs besides Claude Code whose sessions are saved and brought back, by Herdr's own name of each.

import { isSessionId } from "../shared/found-session.js";
import { isRecord } from "../shared/json.js";

/**
 * @typedef {object} OtherSession a session of one of these programs, as a snapshot holds it
 * @property {string} program Herdr's name of it: a key of OTHER_PROGRAMS
 * @property {string} session
 * @property {string | null} [cwd] where it works
 */

/** What each is called for people, and the words that go before a session's id to go on with it. */
export const OTHER_PROGRAMS = {
  codex: { name: "Codex", resume: "codex resume " },
  copilot: { name: "Copilot", resume: "copilot --resume=" },
  antigravity: { name: "Antigravity", resume: "agy --conversation " },
  cursor: { name: "Cursor", resume: "cursor-agent --resume " },
};

/** @typedef {keyof typeof OTHER_PROGRAMS} OtherProgram */

/** @param {unknown} name @returns {name is OtherProgram} */
export function isOtherProgram(name) {
  return typeof name === "string" && Object.hasOwn(OTHER_PROGRAMS, name);
}

/**
 * The session a saved pane has of one of these programs. The file is checked, since what it says ends up in a command.
 * @param {unknown} saved
 * @returns {(OtherSession & { program: OtherProgram }) | undefined}
 */
export function otherSessionOf(saved) {
  if (!isRecord(saved) || !isOtherProgram(saved.program)) return undefined;
  if (typeof saved.session !== "string" || !isSessionId(saved.session)) return undefined;
  return { program: saved.program, session: saved.session, cwd: typeof saved.cwd === "string" ? saved.cwd : null };
}

/**
 * The session a terminal was started with by an earlier restore, from the script in its command line.
 * @param {readonly string[] | null | undefined} argv
 * @param {OtherProgram} program
 * @returns {string | undefined}
 */
export function resumedWith(argv, program) {
  const script = argv?.at(-1) ?? "";
  const { resume } = OTHER_PROGRAMS[program];
  const at = script.lastIndexOf(resume);
  const id = at < 0 ? "" : script.slice(at + resume.length, at + resume.length + 36);
  return isSessionId(id) ? id : undefined;
}
