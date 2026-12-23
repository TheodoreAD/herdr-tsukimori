// Which folder the panel shows the plans of: the shown space's, by the rule the sidebar and Herdr itself
// name a space by (tsukimori-sidebar's core/checkouts.js): the live folder of its first terminal, else the
// folder it was made in. Another tab in focus does not change it.

/**
 * @typedef {object} SpaceFacts what is read of a space
 * @property {string} id
 * @property {string} folder where it was made
 * @property {string | null} machine null for this computer
 * @property {boolean} active the shown one
 * @property {readonly { id: string }[]} tabs
 */

/** @typedef {{ space: string, machine: string | null, folder: string }} Place */

/**
 * @param {readonly SpaceFacts[]} spaces
 * @param {readonly { tab: string, cwd: string | null }[]} panes every pane, in Herdr's order
 * @returns {Place | null} null when no space is shown
 */
export function shownPlace(spaces, panes) {
  const space = spaces.find((one) => one.active);
  if (space === undefined) return null;
  const tabs = new Set(space.tabs.map((tab) => tab.id));
  const folder = panes.find((pane) => tabs.has(pane.tab) && pane.cwd)?.cwd || space.folder;
  return { space: space.id, machine: space.machine, folder };
}
