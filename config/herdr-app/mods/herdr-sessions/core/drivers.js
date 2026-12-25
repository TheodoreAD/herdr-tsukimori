// Whose a session is to close: the person's, or that of the session that started it, its driver. The
// parallel-agents-taudelta skill keeps a record of each session that another one started.

import { isRecord } from "../shared/json.js";

/** @typedef {{ kind: "own" } | { kind: "driven", driver: string | null, name: string | null }} Whose */

/** @param {unknown} value */
const word = (value) => (typeof value === "string" && value.trim() !== "" ? value.trim() : null);

/**
 * @param {string | null} text the session's record, null when there is none
 * @returns {Whose} a record that cannot be read counts as driven: nobody is asked to close what may be another's
 */
export function whoseIs(text) {
  if (text === null) return { kind: "own" };
  /** @type {unknown} */
  let said;
  try {
    said = JSON.parse(text);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    said = null; // read while it was being written
  }
  if (!isRecord(said)) return { kind: "driven", driver: null, name: null };
  if (word(said.handed_by) !== null) return { kind: "own" }; // it was handed its job, and is the person's since
  return { kind: "driven", driver: word(said.driver), name: word(said.driver_name) };
}
