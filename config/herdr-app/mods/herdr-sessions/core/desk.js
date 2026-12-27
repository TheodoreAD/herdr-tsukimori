// What waits on the decision pages, one page for each project, out of the `waiting.json` that plan-conveyor's desk
// keeps for each.

import { folderKey } from "../shared/desk-count.js";
import { isRecord } from "../shared/json.js";

export const SCHEMA = "desk-waiting/1";

/**
 * @typedef {object} Subject
 * @property {string} repo the project's folder
 * @property {string} project its title
 * @property {string} topic "" for the questions without a subject
 * @property {string} title
 * @property {number} questions those that can be answered now; 0 when all were put off
 * @property {number} blocking how many of them hold up work
 * @property {string[]} holdsUp what they hold up, in words
 * @property {number} minutes about how long the answers take
 * @property {number} putOff
 * @property {string[]} sessions the names or ids of those that asked
 */

/** @param {unknown} value */
const textOrNull = (value) => (typeof value === "string" && value !== "" ? value : null);

/** @param {unknown} value */
const count = (value) => (typeof value === "number" && Number.isInteger(value) && value > 0 ? value : 0);

/** @param {unknown} value @returns {string[]} */
const texts = (value) => (Array.isArray(value) ? value.filter((one) => typeof one === "string" && one !== "") : []);

/** @param {string} text @returns {Record<string, unknown> | null} null for a file in a form that is not known here */
function deskOf(text) {
  try {
    const desk = /** @type {unknown} */ (JSON.parse(text));
    return isRecord(desk) && desk.schema === SCHEMA ? desk : null;
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

/** @param {Record<string, unknown>} desk @returns {Subject[]} */
function subjectsOf(desk) {
  const listed = Array.isArray(desk.subjects) ? desk.subjects.filter(isRecord) : [];
  return listed.map((one) => ({
    repo: textOrNull(desk.repo) ?? "",
    project: textOrNull(desk.title) ?? "",
    topic: textOrNull(one.topic) ?? "",
    title: textOrNull(one.title) ?? "No subject",
    questions: count(one.questions),
    blocking: count(one.blocking),
    holdsUp: texts(one.holds_up),
    minutes: count(one.minutes),
    putOff: count(one.put_off),
    sessions: texts(one.sessions),
  }));
}

/**
 * @param {readonly string[]} files the text of each project's `waiting.json`
 * @returns {{ subjects: Subject[], hidden: number }} those that hold up most first, and those put off last; `hidden`
 *   is how many questions wait in projects whose names must not stand beside others. A project that does not say
 *   that it may be shown is one of these.
 */
export function deskSubjects(files) {
  const desks = files.map(deskOf).filter((desk) => desk !== null);
  const shown = desks.filter((desk) => desk.private === false).flatMap(subjectsOf);
  const kept = desks.filter((desk) => desk.private !== false).flatMap(subjectsOf);
  return {
    subjects: shown
      .filter((one) => one.questions + one.putOff > 0)
      .toSorted((a, b) => b.blocking - a.blocking || b.questions - a.questions || (a.title < b.title ? -1 : 1)),
    hidden: kept.reduce((sum, one) => sum + one.questions, 0),
  };
}

/**
 * What Herdr shows: the number on the decision pages, and each project's own. A project that may not be shown counts
 * in the total and has no entry of its own.
 * @param {readonly string[]} files the text of each project's `waiting.json`
 * @returns {import("../shared/desk-count.js").DeskCounts}
 */
export function deskCounts(files) {
  const { subjects, hidden } = deskSubjects(files);
  /** @type {Record<string, number>} */
  const repos = {};
  for (const { repo, questions } of subjects) {
    if (repo === "" || questions === 0) continue;
    const key = folderKey(repo);
    repos[key] = (repos[key] ?? 0) + questions;
  }
  return { total: subjects.reduce((sum, one) => sum + one.questions, hidden), repos };
}
