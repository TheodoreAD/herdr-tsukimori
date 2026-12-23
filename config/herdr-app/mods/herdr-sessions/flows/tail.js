// The end of a transcript, which costs two calls of `hc`, or two programs for a file over 64 MB.

import { completeLines } from "../shared/hc-file.js";

/** @import { Host } from "./host-type.js" */

/** Of a file too big to be read by lines. */
const TAIL_BYTES = 400_000;
/** More lines than any file has: the answer says how many there are. */
const PAST_ANY = 2_000_000_000;

/**
 * @param {Host} host
 * @param {string} path
 * @param {number} count
 * @returns {Promise<string[]>} the last lines of a file; none when it is gone
 */
export async function tailOf(host, path, count) {
  const end = await host.readLines(path, PAST_ANY);
  if (end.kind === "missing" || end.kind === "failed") return [];
  if (end.kind === "past-end") {
    const rest = await host.readLines(path, Math.max(1, end.total - count + 1));
    if (rest.kind === "lines" && rest.last >= rest.total) return completeLines(rest.text).lines;
  }
  // Too big for `hc`, or a line in it is: the bytes at its end. The first line of them is cut.
  const stat = await host.statFile(path);
  if (stat === undefined) return [];
  const text = await host.readFrom(path, Math.max(0, stat.size - TAIL_BYTES), TAIL_BYTES);
  return completeLines(text).lines;
}
