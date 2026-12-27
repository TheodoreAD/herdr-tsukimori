// Showing and hiding the scene. It is a block of the layout beside the terminals, hidden until asked for, so
// that nothing of the terminals is lost while it shows, and it is still there after a restart.

/** @import { Host } from "./host-type.js" */

/** Which of the two scenes shows: "clearing" or "festival". */
export const MODE_KEY = "tsukimori-clearing.mode";
const SIDEBAR_KEY = "tsukimori-clearing.sidebar"; // whether the sidebar was open before
const BLOCK = "clearing";
const TERMINALS = "main";
const SIDEBAR = "sidebar";

/**
 * @param {unknown} node
 * @param {string} id
 * @returns {{ hidden?: unknown } | null} the block of the layout with that id
 */
export function findBlock(node, id) {
  if (typeof node !== "object" || node === null) return null;
  if (!Array.isArray(node) && /** @type {{ id?: unknown }} */ (node).id === id) return node;
  for (const child of Object.values(node)) {
    const found = findBlock(child, id);
    if (found !== null) return found;
  }
  return null;
}

/** @param {Host} host @param {string} id */
function shows(host, id) {
  const block = findBlock(host.layout(), id);
  return block !== null && block.hidden !== true;
}

/** @param {Host} host */
export const isShown = (host) => shows(host, BLOCK);

/** Whether anybody can see the scene: it shows, and the window is not minimized. @param {Host} host */
export const isSeen = (host) => host.visible() && isShown(host);

/**
 * @param {Host} host
 * @param {boolean} [on] whether to show the scene; without it, the other way round
 */
export function toggle(host, on = !isShown(host)) {
  if (on === isShown(host) || findBlock(host.layout(), BLOCK) === null) return;
  if (on) {
    host.setShared(SIDEBAR_KEY, shows(host, SIDEBAR));
    host.run("layout.show", { id: BLOCK });
    host.run("layout.hide", { id: TERMINALS });
    host.run("layout.hide", { id: SIDEBAR });
    return;
  }
  host.run("layout.show", { id: TERMINALS });
  if (host.shared(SIDEBAR_KEY) !== false) host.run("layout.show", { id: SIDEBAR });
  host.run("layout.hide", { id: BLOCK });
  // The scene had the keyboard. Without this, what is typed next would go nowhere.
  const pane = host.panes().find((one) => one.focused);
  if (pane !== undefined) host.run("pane.focus", { pane: pane.pane });
}
