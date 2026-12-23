// The one list has three views, and one of them is chosen: the spaces in the user's own order, the spaces
// with the latest activity first, or the agents by who needs the user. What each is called and says is here,
// with how the choice is read, and how it is taken over from the two tabs and the menu that came before.

/** @typedef {"spaces" | "recent" | "waiting"} View */

export const VIEWS = /** @type {const} */ ([
  { id: "spaces", word: "Spaces", glyph: "layers", says: "Spaces in your own order (drag to change)" },
  { id: "recent", word: "Recent", glyph: "clock", says: "Spaces with the latest activity first" },
  { id: "waiting", word: "Waiting", glyph: "bell", says: "Agents by who needs you first" },
]);

/**
 * @param {unknown} value
 * @returns {View | null} the view it names, null for anything else
 */
export const readView = (value) => VIEWS.find((view) => view.id === value)?.id ?? null;

/**
 * What the two tabs and the spaces' order amount to as a view.
 * @param {unknown} tab the tab that was on show, "spaces" or "agents"
 * @param {unknown} spacesSort the order the spaces had, "manual" or "recent"
 * @returns {View | null} null when neither says, which leaves the setting in force
 */
export const takenOver = (tab, spacesSort) =>
  tab === "agents" ? "waiting" : spacesSort === "recent" ? "recent" : null;

/**
 * @typedef {object} Kept what is known of the choice
 * @property {unknown} saved the chosen view, whatever shared state holds
 * @property {unknown} tab the old tab, read while no view is chosen
 * @property {unknown} spacesSort the old order, read while no view is chosen
 * @property {View} setting where the list starts
 */

/**
 * @param {Kept} kept
 * @returns {View} the view on show
 */
export const viewOf = ({ saved, tab, spacesSort, setting }) => readView(saved) ?? takenOver(tab, spacesSort) ?? setting;
