// Copy of shared/open-call.js: edit the source, then run `inv herdr.sync-shared`

// A note from one mod to the session panel: open this call of that terminal's session. The sidebar leaves it at a
// click on a subagent, the panel opens the row once it has the session's timeline, and the toolbar, which brings
// each space's own panel back at a switch, leaves the panel named in it on screen.

export const OPEN_CALL_KEY = "tsukimori.open-call";
/** How long a note is good for: a long session can take some seconds to read. An older one is left from before. */
export const OPEN_CALL_MS = 60_000;

/**
 * @typedef {object} OpenCall
 * @property {string} address the terminal whose session it is
 * @property {string} call the id of the tool call
 * @property {string} panel the layout's id of the session panel in its stack
 * @property {number} at when it was asked for, epoch milliseconds
 */

/**
 * @param {unknown} raw the shared value
 * @param {number} now epoch milliseconds
 * @param {number} [goodFor]
 * @returns {OpenCall | null} null when there is none that still counts
 */
export function openCallOf(raw, now, goodFor = OPEN_CALL_MS) {
  if (typeof raw !== "object" || raw === null) return null;
  const { address, call, panel, at } = /** @type {Record<string, unknown>} */ (raw);
  if (typeof address !== "string" || typeof call !== "string" || typeof panel !== "string") return null;
  if (typeof at !== "number" || at > now || now - at >= goodFor) return null;
  return { address, call, panel, at };
}
