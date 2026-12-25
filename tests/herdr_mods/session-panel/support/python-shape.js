// The session panel's goldens are what the Python helper returned. The port keeps that parse and adds
// fields of its own that belong to reading, not to parsing: a line cursor beside the byte offset, where
// each call and a subagent's report sit, whether herdr-core refused the file as too large, how long a subagent has been quiet
// and whether it was marked as finished, and a cache version bumped
// for them. These two functions show a parse and a stamp the way the Python had them, so a golden still
// says what the parse is; flows/transcripts.js has its own tests for the cursor (flows.test.js).

import { commandLabel } from "../../../../config/herdr-app/mods/session-panel/core/tool-calls.js";
import { CACHE_VERSION } from "../../../../config/herdr-app/mods/session-panel/core/turns.js";
import { SPACE_CLASS } from "../../../../config/herdr-app/mods/session-panel/shared/text.js";

// The Python showed the first program of a command, where the port says what the command does (`gist`).
const SPACE = `[${SPACE_CLASS}]`;
const PROGRAM = new RegExp(
  `^${SPACE}*(?:(?:cd|Set-Location)${SPACE}+(?:"[^"]*"|'[^']*'|[^${SPACE_CLASS}]+)${SPACE}*(?:&&|;)${SPACE}*)?(?:&${SPACE}*)?["']?([A-Za-z][\\p{L}\\p{N}_.-]*)`,
  "u",
);

/**
 * @param {string} command
 * @returns {string} the program the command's label starts with, or nothing
 */
export function commandProgram(command) {
  return PROGRAM.exec(commandLabel(command))?.[1] ?? "";
}

/**
 * Every shell call in `value` as the Python had it: with its first program, and no `gist`.
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function callsAsPython(value) {
  if (Array.isArray(value)) return /** @type {T} */ (value.map(callsAsPython));
  if (typeof value !== "object" || value === null) return value;
  /** @type {Record<string, unknown>} */
  const shown = Object.fromEntries(Object.entries(value).map(([key, each]) => [key, callsAsPython(each)]));
  if (shown.kind === "shell" && "runs" in shown) {
    delete shown.gist;
    shown.program = commandProgram(String(shown.label));
  }
  return /** @type {T} */ (shown);
}

/** The cache version the Python wrote, which the goldens carry. */
export const PYTHON_CACHE_VERSION = 13;

/**
 * @template {{ version?: number, lines?: number, big?: boolean, quiet?: number, finished?: boolean, call_at?: unknown, report?: unknown, agents?: Record<string, unknown> }} T
 * @param {T} parsed a session state, or a subagent's
 * @returns {Omit<T, "lines" | "big" | "quiet" | "finished" | "call_at" | "report">}
 */
export function asPython(parsed) {
  const { lines: _lines, big: _big, quiet: _quiet, finished: _finished, call_at: _callAt, report: _report, ...rest } = parsed;
  if (rest.version !== undefined) rest.version = PYTHON_CACHE_VERSION;
  if (rest.agents) {
    rest.agents = Object.fromEntries(Object.entries(rest.agents).map(([name, agent]) => [name, asPython(/** @type {object} */ (agent))]));
  }
  return callsAsPython(rest);
}

/**
 * @param {string} stamp what `stampOf` made, which starts with the cache version
 * @returns {string} the same, with the Python's version
 */
export function pythonStamp(stamp) {
  return stamp.replace(/^\d+:/u, `${PYTHON_CACHE_VERSION}:`);
}

/**
 * @param {string} stamp a stamp a golden sends in, which starts with the Python's version
 * @returns {string} the same, with the version the port stamps
 */
export function portStamp(stamp) {
  return stamp.replace(/^\d+:/u, `${CACHE_VERSION}:`);
}
