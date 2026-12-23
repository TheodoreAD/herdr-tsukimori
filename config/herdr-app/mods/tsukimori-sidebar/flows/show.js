// Bringing a session on screen.

import { isRecord, textOrNull } from "../core/json.js";
import { stepsTo } from "../core/layout-tree.js";
import { OPEN_CALL_KEY } from "../shared/open-call.js";

/** @import { Host } from "./host-type.js" */

/**
 * Where a session is: in a tab of its own, or, for a sub-agent that has none, its terminal.
 * @typedef {{ space: string, tab: string, pane: string } | { terminal: string }} Target
 */

/**
 * @param {unknown} given what a popup got as props
 * @returns {Target | null}
 */
export function targetOf(given) {
  if (!isRecord(given)) return null;
  const terminal = textOrNull(given.terminal);
  if (terminal !== null) return { terminal };
  const space = textOrNull(given.space);
  const tab = textOrNull(given.tab);
  const pane = textOrNull(given.pane);
  return space === null || tab === null || pane === null ? null : { space, tab, pane };
}

/**
 * Shows the session: its space, its tab, its pane.
 * @param {Host} host
 * @param {Target} target
 */
export function showSession(host, target) {
  if ("terminal" in target) {
    host.run("pane.focus", { terminal: target.terminal });
    return;
  }
  host.run("space.select", { id: target.space });
  host.run("tab.select", { id: target.tab });
  host.run("pane.focus", { pane: target.pane });
}

/** The mod whose panel shows a session's timeline. */
const SESSION_PANEL = "session-panel";

/**
 * Shows a session and, in the session panel, one of its calls. The note goes out first: the toolbar reads it when it
 * sees the space change. A layout without that panel shows the session alone.
 * @param {Host} host
 * @param {Target} target
 * @param {string} address the session's terminal
 * @param {string | null} call the call's id, null when it is not known
 */
export function showCall(host, target, address, call) {
  const found = call === null ? null : stepsTo(host.layout(), SESSION_PANEL);
  if (found !== null) host.setShared(OPEN_CALL_KEY, { address, call, panel: found.panel, at: host.now() });
  showSession(host, target);
  for (const { name, args } of found?.steps ?? []) host.run(name, args);
}
