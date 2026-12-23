// Copy of shared/last-lines.js: edit the source, then run `inv herdr.sync-shared`

// The end of a file, for what a program writes down again and again and only the newest of matters.

import { completeLines } from "./hc-file.js";

/** @import { OsHost } from "./os-types.js" */

const TAIL_BYTES = 512 * 1024; // of a file too large to be read by lines

/**
 * The last lines of a file, without reading the rest of it into the mod.
 * @param {Pick<OsHost, "readLines" | "readFrom" | "statFile">} host
 * @param {string} path
 * @param {number} count
 * @returns {Promise<string[]>} none when it cannot be read
 */
export async function lastLines(host, path, count) {
  // A line past the end of any file: the answer says how many there are.
  const asked = await host.readLines(path, Number.MAX_SAFE_INTEGER);
  if (asked.kind === "too-big") {
    const stat = await host.statFile(path);
    if (stat === undefined) return [];
    const from = Math.max(0, stat.size - TAIL_BYTES);
    return (await host.readFrom(path, from, TAIL_BYTES)).split("\n").slice(-count);
  }
  if (asked.kind !== "past-end") return [];
  /** @type {string[]} */
  const lines = [];
  for (let next = Math.max(1, asked.total - count + 1); next <= asked.total; ) {
    const read = await host.readLines(path, next);
    if (read.kind !== "lines" || read.last < next) break;
    lines.push(...completeLines(read.text).lines);
    next = read.last + 1;
  }
  return lines;
}
