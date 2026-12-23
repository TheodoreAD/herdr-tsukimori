// Copy of shared/found-session.js: edit the source, then run `inv herdr.sync-shared`

// What the modules that find a program's session have in common: codex-sessions.js, copilot-sessions.js,
// antigravity-sessions.js and cursor-sessions.js.

/** @import { OsHost } from "./os-types.js" */

/**
 * What finding a session asks of a mod's Host.
 * @typedef {object} OwnFindHost
 * @property {string} home the user's home directory, with `/` separators
 * @property {() => number} now epoch milliseconds
 * @property {(path: string) => Promise<string | null>} readText a text file of at most 1 MiB, or null when it is
 *   absent or cannot be read
 * @property {(path: string) => Promise<string[]>} listDir the names in a folder; none when it is absent
 * @property {(path: string) => Promise<boolean>} exists
 *
 * @typedef {OwnFindHost & Pick<OsHost, "readLines" | "readFrom" | "statFile">} FindHost
 */

/**
 * What is kept from one search to the next.
 * @typedef {object} FindCache
 * @property {Map<string, { at: number, value: unknown }>} memo answers that stay good for a while
 * @property {Map<string, string>} transcripts where each session's file is, by its id
 */

/**
 * @typedef {object} FoundSession
 * @property {string | undefined} id undefined for a program that runs and has no session yet
 * @property {string | undefined} path its file, undefined when it has none yet
 * @property {string | null} folder where it works, as the program writes it
 * @property {string | null} name the one it has besides its first prompt
 */

const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u;

/** @param {string} text @returns {boolean} whether it is the id of a session of one of these programs */
export function isSessionId(text) {
  return ID.test(text);
}

/** @param {string} path @returns {string} a folder's path as it can be compared: Windows' has two ways to be written */
export function comparable(path) {
  const slashed = path.replaceAll("\\", "/").replace(/\/+$/u, "");
  return /^[A-Za-z]:/u.test(slashed) ? slashed.toLowerCase() : slashed;
}
