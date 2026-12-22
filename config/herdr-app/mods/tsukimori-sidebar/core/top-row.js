// The top of the sidebar: which of its parts fit on one row, what the fold button does, and where its menu
// opens. Widths are the layout's px (the same a mod writes), and are estimates of the text where they say
// how much room the parts need: a mod cannot ask an element how wide it came out.

/** The sidebar's width when the layout gives none. */
export const DEFAULT_WIDTH = 268;
/** Narrower than this the sidebar is a rail, as Herdr's own sidebar mods have it. */
export const RAIL_BELOW = 160;
/** What macOS' own window buttons cover at the row's left, over a layout with no title bar. */
export const LIGHTS_INSET = 76;
/** The row's padding where nothing covers it, on each side. */
export const EDGE = 6;
/** The room the fold button, both tabs, the menu and the + take with their gaps: the estimate that 220 px holds. */
export const ROW_PARTS = 202;
/** The rail's width: the second one is wide enough for macOS' window buttons. */
const RAIL = 44;
const MAC_RAIL = 76;

/** @typedef {"spaces" | "agents"} Tab */

/**
 * @typedef {object} RowWindow what `window()` says, less what the row does not read
 * @property {string} platform
 * @property {string} [titlebar]
 * @property {boolean} [fullscreen]
 */

/**
 * @typedef {object} RowPlan
 * @property {boolean} rail
 * @property {number} inset the row's left padding
 * @property {boolean} tabs whether the tabs are on the top row
 * @property {boolean} toggle whether the fold button is on the top row
 * @property {"tabs" | "toggle" | null} under what the top row has no room for, which the lists draw under it
 */

/**
 * @param {unknown} value the saved tab, whatever it is
 * @returns {Tab} "spaces" for anything else, the Projects tab that was among it too
 */
export const readTab = (value) => (value === "agents" ? "agents" : "spaces");

/**
 * The top row is a block of one fixed height, so what does not fit beside macOS' window buttons goes under
 * it, into the lists, rather than onto a second line of its own.
 * @param {number} width the sidebar's
 * @param {RowWindow | null} win null when there is no window (a check)
 * @returns {RowPlan}
 */
export function rowPlan(width, win) {
  const lights = win?.platform === "macos" && win.titlebar !== "system" && win.fullscreen !== true;
  if (width < RAIL_BELOW) {
    // The window buttons fill the mac rail's row.
    return { rail: true, inset: 0, tabs: false, toggle: !lights, under: lights ? "toggle" : null };
  }
  const inset = lights ? LIGHTS_INSET : EDGE;
  const tabs = width - inset - EDGE >= ROW_PARTS;
  return { rail: false, inset, tabs, toggle: true, under: tabs ? null : "tabs" };
}

/**
 * What the fold button does, with the shared values Herdr's own sidebar mods keep.
 * @param {{ width: number | undefined, saved: unknown, platform: string | undefined }} now the sidebar's
 *   width, the width it had before it became a rail, and the platform
 * @returns {{ remember: number | null, collapsed: boolean, px: number }} the width to keep, whether
 *   it is now a rail, and its new width
 */
export function sidebarToggle({ width, saved, platform }) {
  const rail = (width ?? Number.POSITIVE_INFINITY) < RAIL_BELOW;
  if (rail) return { remember: null, collapsed: false, px: typeof saved === "number" ? saved : DEFAULT_WIDTH };
  return { remember: width ?? null, collapsed: true, px: platform === "macos" ? MAC_RAIL : RAIL };
}

/**
 * @param {{ x: number, y: number, width: number, height: number } | undefined} button its bounds, window px,
 *   from the last press on it
 * @param {number} menuWidth window px
 * @returns {{ x: number, y: number } | undefined} under the button, their right edges in line
 */
export function menuAnchor(button, menuWidth) {
  if (button === undefined) return undefined;
  return { x: Math.max(0, button.x + button.width - menuWidth), y: button.y + button.height + 6 };
}
