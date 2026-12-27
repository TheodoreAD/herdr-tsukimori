// Copy of shared/desk-count.js: edit the source, then run `inv herdr.sync-shared`

// How many questions wait on the decision pages, as herdr-sessions publishes it and the toolbar, the status bar,
// the clearing and the sidebar show it.

export const DESK_KEY = "tsukimori.desk";

/**
 * @typedef {object} DeskCounts
 * @property {number} total every question that can be answered now
 * @property {Record<string, number>} repos those of each project that may be named, by `folderKey` of its folder
 */

/**
 * A folder as it is compared: one kind of separator, none at the end, and on a Windows drive in small letters.
 * @param {string} folder
 */
export function folderKey(folder) {
  const path = folder.replaceAll("\\", "/").replace(/\/+$/u, "");
  return /^[a-z]:/iu.test(path) ? path.toLowerCase() : path;
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const record = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/** @param {unknown} value */
const count = (value) => (typeof value === "number" && Number.isInteger(value) && value > 0 ? value : 0);

/** @param {unknown} published the shared value @returns {number | null} null where no decision page is known */
export const deskTotal = (published) => (record(published) ? count(published.total) : null);

/** @param {unknown} published the shared value @param {string} folder a space's folder on this computer */
export const repoCount = (published, folder) =>
  record(published) && record(published.repos) && folder !== "" ? count(published.repos[folderKey(folder)]) : 0;
