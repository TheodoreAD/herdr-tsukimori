// The changed lines of an edit that is written as a patch, as the rows the panel draws: `+`, `-`, a space for
// context and `@` between hunks. Two notations: the agents' own ("*** Begin Patch", a file after another) and a
// unified diff of one file.

import { splitTextLines } from "../shared/text.js";

/** @typedef {[sign: string, line: string]} Row */
/** @typedef {{ path: string, rows: Row[] }} FilePatch */

const FILE = /^\*\*\* (Add|Update|Delete) File: (.+)$/u;
const MOVE = /^\*\*\* Move to: (.+)$/u;

/**
 * @param {string} line
 * @returns {Row}
 */
const row = (line) => (/^[-+ ]/u.test(line) ? [line.slice(0, 1), line.slice(1)] : [" ", line]);

/**
 * @param {string} text a patch that opens with "*** Begin Patch"
 * @returns {FilePatch[]} each file it changes, a moved one under its new name
 */
export function agentPatch(text) {
  /** @type {FilePatch[]} */
  const files = [];
  for (const line of splitTextLines(text)) {
    const opens = FILE.exec(line);
    const file = files.at(-1);
    if (opens) files.push({ path: (opens[2] ?? "").trim(), rows: [] });
    else if (file === undefined) continue;
    else if (MOVE.test(line)) file.path = (MOVE.exec(line)?.[1] ?? "").trim();
    else if (line.startsWith("*** ")) continue;
    else if (line.startsWith("@@")) {
      if (file.rows.length > 0) file.rows.push(["@", ""]);
    } else file.rows.push(row(line));
  }
  return files;
}

/**
 * @param {string} text a unified diff of one file, with or without its two header lines
 * @returns {Row[]}
 */
export function unifiedRows(text) {
  /** @type {Row[]} */
  const rows = [];
  let inside = false;
  for (const line of splitTextLines(text)) {
    if (line.startsWith("@@")) {
      if (inside) rows.push(["@", ""]);
      inside = true;
    } else if (inside && !line.startsWith("\\")) rows.push(row(line)); // "\\ No newline at end of file"
  }
  return rows;
}

/** @param {readonly Row[]} rows @returns {[added: number, removed: number]} */
export function rowCounts(rows) {
  const of = (/** @type {string} */ sign) => rows.filter(([one]) => one === sign).length;
  return [of("+"), of("-")];
}
