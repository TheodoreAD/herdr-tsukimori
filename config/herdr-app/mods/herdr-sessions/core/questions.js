// A question an agent put on the user's list, as the parallel-agents-taudelta skill records it: one JSON file
// for each, which stays after the question is settled.

import { parseIsoInstant } from "../shared/iso-time.js";
import { isRecord } from "../shared/json.js";

/**
 * @typedef {object} Question
 * @property {string} id
 * @property {string | null} title a few words for it
 * @property {string} text
 * @property {string[]} choices
 * @property {number | null} recommended the number of a choice, from 1
 * @property {string | null} blocks the work that stands still until it is answered
 * @property {string | null} otherwise what happens without an answer
 * @property {string | null} from the name of the session it comes from
 * @property {string | null} file where the details are
 * @property {number | null} at when it was asked, epoch milliseconds
 */

/** @param {unknown} value */
const words = (value) => (typeof value === "string" && value.trim() !== "" ? value.replace(/\s+/gu, " ").trim() : null);

/** @param {unknown} value */
function instant(value) {
  try {
    return typeof value === "string" ? parseIsoInstant(value) : null;
  } catch (error) {
    if (error instanceof RangeError) return null; // not a time
    throw error;
  }
}

/**
 * @param {string} text the file
 * @returns {{ kind: "open", question: Question, session: string | null } | { kind: "settled" } | { kind: "unreadable" }}
 */
export function questionOf(text) {
  /** @type {unknown} */
  let said;
  try {
    said = JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return { kind: "unreadable" }; // read while it was being written
    throw error;
  }
  if (!isRecord(said)) return { kind: "unreadable" };
  const asked = words(said.question);
  if (typeof said.id !== "string" || asked === null) return { kind: "unreadable" };
  if (said.state !== "open") return { kind: "settled" };
  const choices = Array.isArray(said.choices) ? said.choices.map(words).filter((one) => one !== null) : [];
  const { recommended } = said;
  return {
    kind: "open",
    session: words(said.session),
    question: {
      id: said.id,
      title: words(said.title),
      text: asked,
      choices,
      recommended: typeof recommended === "number" && choices[recommended - 1] !== undefined ? recommended : null,
      blocks: words(said.blocks),
      otherwise: words(said.otherwise),
      from: words(said.asked_by) ?? words(said.session_name),
      file: words(said.file),
      at: instant(said.started),
    },
  };
}

/**
 * @template {Question} Q
 * @param {readonly Q[]} questions
 * @returns {Q[]} those that hold up work first, then the oldest first
 */
export function inOrder(questions) {
  return [...questions].sort(
    (a, b) => Number(a.blocks === null) - Number(b.blocks === null) || (a.at ?? 0) - (b.at ?? 0),
  );
}
