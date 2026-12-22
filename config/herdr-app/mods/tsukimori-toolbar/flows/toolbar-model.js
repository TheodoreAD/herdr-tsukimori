// What the toolbar draws, decided from what Herdr shows now: which buttons are on the bar, which have
// gone to the ⋮, the window's buttons, and how far the bar is inset. The view only draws it.

import { arranged, partition } from "../core/arrangement.js";
import { shownButtons } from "../core/buttons.js";
import { fitCount, METRICS, toolbarSpace, usedWidth } from "../core/overflow.js";
import { COMMANDS_ACTION, commandsWidth, SEARCH_ACTION, searchFit, shortcutOf } from "../core/search.js";
import { leftInset, windowControls } from "../core/window-controls.js";
import { currentPreferences } from "./arrange.js";

/** @import { Button } from "../core/buttons.js" */
/** @import { SearchFit } from "../core/search.js" */
/** @import { Control } from "../core/window-controls.js" */
/** @import { Host } from "./host-type.js" */

/**
 * @typedef {object} ToolbarModel
 * @property {Button[]} visible the buttons on the bar, left to right
 * @property {Button[]} overflow the buttons in the ⋮, alphabetically: hidden ones and ones with no room
 * @property {Button[]} reachable every button whose `when` holds, in the toolbar's order, hidden ones too
 * @property {Control[]} controls the window's buttons to draw
 * @property {number} inset the bar's left padding
 * @property {SearchFit} search the field in the middle, in the room the buttons leave
 * @property {string | null} shortcut what the field says opens it
 * @property {string | null} commandsShortcut what the button for the command palette says opens it
 */

/**
 * @param {Host} host
 * @param {readonly Button[]} buttons every button the layout defines
 * @param {ReadonlySet<string>} files the files a button's `when` names that exist
 * @param {number} barWidth the bar's width in the px a mod writes, which is the window's px divided by the zoom
 * @returns {ToolbarModel}
 */
export function toolbarModel(host, buttons, files, barWidth) {
  const root = host.layout();
  const win = host.window();
  const controls = windowControls(win);
  const inset = leftInset(win, root, host.zoom());
  const shown = shownButtons(buttons, root, files);
  const preferences = currentPreferences(host);
  const wanted = arranged(shown, preferences).filter((button) => !preferences.hidden.includes(button.id));
  const space = toolbarSpace(barWidth, { windowControls: controls.length, inset });
  const { visible, overflow } = partition(shown, preferences, fitCount(wanted, space));
  // The buttons are placed first, so the field never takes their room. It adds two children to the bar,
  // itself and a second spacer, and with each a gap.
  const mac = win?.platform === "macos";
  const shortcut = shortcutOf(host.keys(), mac, SEARCH_ACTION);
  const commandsShortcut = shortcutOf(host.keys(), mac, COMMANDS_ACTION);
  const search = searchFit(
    space - usedWidth(visible) - 2 * METRICS.gapPx,
    commandsWidth(commandsShortcut) + METRICS.gapPx,
  );
  return {
    visible,
    overflow,
    reachable: arranged(shown, preferences),
    controls,
    inset,
    search,
    shortcut,
    commandsShortcut,
  };
}
