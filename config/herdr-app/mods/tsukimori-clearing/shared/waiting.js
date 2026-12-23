// Copy of shared/waiting.js: edit the source, then run `inv herdr.sync-shared`

// When a session waits for the user, as every mod that shows sessions answers it: the sidebar's creatures and
// its Waiting view, the count in the status bar, and the clearing. "Done" and "idle" mean that nothing is asked
// of the user; a session at rest with an open question is neither, whether or not anything stands still for it.

/** @typedef {{ blocks?: unknown }} Asked what this reads of an open question, as herdr-sessions published it */

/** @param {string} status @returns {boolean} whether the session has ended its turn */
export const isAtRest = (status) => status === "idle" || status === "done";

/**
 * @template {string} S
 * @param {S} status
 * @param {readonly Asked[]} asked the session's open questions
 * @returns {S | "blocked"} the state its creature shows
 */
export function shownStatus(status, asked) {
  return isAtRest(status) && asked.length > 0 ? "blocked" : status;
}

/**
 * @param {string} status
 * @param {readonly Asked[]} asked the session's open questions
 * @returns {boolean} whether it waits for the user. One that works on does so only for a question that holds up
 *   other work.
 */
export function waitsForUser(status, asked) {
  if (shownStatus(status, asked) === "blocked") return true;
  return asked.some(({ blocks }) => typeof blocks === "string" && blocks !== "");
}

/**
 * @param {unknown} published the open questions, as herdr-sessions published them
 * @returns {Map<string, Asked[]>} by the terminal of the session that asked; one that has ended has none
 */
export function askedBySession(published) {
  /** @type {Map<string, Asked[]>} */
  const found = new Map();
  for (const one of Array.isArray(published) ? published : []) {
    if (typeof one !== "object" || one === null || typeof one.address !== "string") continue;
    found.set(one.address, [...(found.get(one.address) ?? []), one]);
  }
  return found;
}
