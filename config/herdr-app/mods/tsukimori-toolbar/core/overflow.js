// How many buttons fit on the toolbar, and where the ⋮ menu goes. The widths are estimates from the
// label's length, not measurements: a mod cannot ask a text element how wide it came out. They err wide,
// so a button goes to the ⋮ a little early rather than being squeezed off the edge of the window. The
// constants are the ones the view draws with (views/ui.js), kept together here so a test can hold them.

/** @import { Button } from "./buttons.js" */

/**
 * @typedef {object} Metrics
 * @property {number} charPx the width of one character of a label, at the button's text size
 * @property {number} paddingPx a button's padding, both sides together
 * @property {number} iconPx an icon, and the gap after it
 * @property {number} gapPx between neighbours on the toolbar
 * @property {number} separatorPx a group separator: its line and its margins
 * @property {number} controlPx a square control: the +, the ⋮
 * @property {number} windowPx a window button, which has no gap to its neighbours
 */

/** @type {Readonly<Metrics>} */
export const METRICS = Object.freeze({
  charPx: 7,
  paddingPx: 16,
  iconPx: 19,
  gapPx: 6,
  separatorPx: 9,
  controlPx: 26,
  windowPx: 42,
});

/** The bar's own padding, both sides together. */
export const BAR_PADDING_PX = 20;

/**
 * @param {Button} button
 * @param {Readonly<Metrics>} [metrics]
 * @returns {number} the width the button is drawn at, estimated
 */
export function buttonWidth(button, metrics = METRICS) {
  return metrics.paddingPx + (button.icon === undefined ? 0 : metrics.iconPx) + button.label.length * metrics.charPx;
}

/**
 * The width of buttons on the toolbar: each takes its width and the gap to the one before; a change of
 * group takes a separator too.
 * @param {readonly Button[]} buttons in drawing order
 * @param {Readonly<Metrics>} [metrics]
 * @returns {number}
 */
export function usedWidth(buttons, metrics = METRICS) {
  let used = 0;
  buttons.forEach((button, index) => {
    const previous = buttons[index - 1];
    const separator = previous !== undefined && previous.group !== button.group ? metrics.separatorPx : 0;
    used += (index > 0 ? metrics.gapPx + separator : 0) + buttonWidth(button, metrics);
  });
  return used;
}

/**
 * @param {readonly Button[]} buttons in drawing order
 * @param {number} available
 * @param {Readonly<Metrics>} [metrics]
 * @returns {number} how many of the buttons, from the first, fit in `available` px
 */
export function fitCount(buttons, available, metrics = METRICS) {
  let count = 0;
  while (count < buttons.length && usedWidth(buttons.slice(0, count + 1), metrics) <= available) count += 1;
  return count;
}

/**
 * The width the toolbar's buttons may use: the bar's width less its padding, the + and the ⋮ with their
 * gaps, the window controls when there are any, and what the macOS traffic lights take.
 * @param {number} barWidth
 * @param {{ windowControls: number, inset: number }} around how many window buttons are drawn, and the
 *   room kept at the left edge
 * @param {Readonly<Metrics>} [metrics]
 * @returns {number} never negative
 */
export function toolbarSpace(barWidth, around, metrics = METRICS) {
  const own = 2 * (metrics.controlPx + metrics.gapPx);
  const windows = around.windowControls === 0 ? 0 : metrics.gapPx + around.windowControls * metrics.windowPx;
  return Math.max(0, barWidth - (BAR_PADDING_PX + around.inset + own + windows));
}

/**
 * @param {number} rows how many entries the ⋮ menu lists
 * @returns {number} the menu's height: 32px rows with 2px between, 5px padding, and a row's worth when empty
 */
export function menuHeight(rows) {
  return Math.min(420, Math.max(1, rows) * 34 + 8);
}

/**
 * @typedef {{ x: number, y: number, width: number, height: number }} Bounds
 */

/**
 * Where the ⋮ menu opens: right-aligned under the ⋮ when its bounds are known, else under the right edge
 * of the bar, else nowhere (the pointer's place, which Herdr chooses).
 * @param {Bounds | undefined} more the ⋮ button's bounds, window pixels, from the last pointer event on it
 * @param {Bounds | undefined} bar the bar's bounds, likewise
 * @param {number} menuWidth
 * @returns {{ x: number, y: number } | undefined}
 */
export function menuAnchor(more, bar, menuWidth) {
  if (more !== undefined) return { x: Math.max(0, more.x + more.width - menuWidth), y: more.y + more.height + 6 };
  if (bar !== undefined) return { x: Math.max(0, bar.x + bar.width - menuWidth - 10), y: bar.y + bar.height };
  return undefined;
}
