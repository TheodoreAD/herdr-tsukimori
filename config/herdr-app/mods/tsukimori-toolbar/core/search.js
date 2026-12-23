// The middle of the bar: the "Go to" field, what size it can be in the room the buttons leave, the button for
// the command palette beside it, and how their shortcuts are written. The shortcut is read from the keys Herdr has bound, never assumed; one
// this cannot write for certain is not shown.

/** @typedef {{ section: string, keys: string, action: string }} KeyBinding one line of `keys()` */

/** @typedef {{ kind: "field", width: number, commands: boolean } | { kind: "icon" } | { kind: "none" }} SearchFit */

/** The narrowest and the widest the field is, and what its icon alone takes, in px. */
export const SEARCH = Object.freeze({ min: 200, max: 420, icon: 26 });
/** What the field opens: the picker, which finds spaces, tabs and agents. Herdr's palette finds commands only. */
export const SEARCH_ACTION = "mod.open:picker";

/** The button beside the field: Herdr's command palette. */
export const COMMANDS_ACTION = "app.palette";
export const COMMANDS_LABEL = "Commands";

/** The narrowest field that says all of what it finds, in px. */
const FULL_LABEL_FROM = 300;

/** What the field finds, in full: its tooltip and its name for a screen reader. */
export const SEARCH_LABEL = "Go to a space, tab or agent";

/**
 * @param {number} width the field's
 * @returns {string} what it says
 */
export const searchText = (width) => (width >= FULL_LABEL_FROM ? SEARCH_LABEL : "Go to…");

/** A letter of the button's 11 px text, and its padding with the gap between its word and its keys, in px. */
const LETTER = 6.5;
const AROUND = 26;

/**
 * @param {string | null} shortcut the keys that open it, as written
 * @returns {number} the width of the button for the command palette
 */
export const commandsWidth = (shortcut) =>
  Math.ceil(AROUND + (COMMANDS_LABEL.length + (shortcut?.length ?? 0)) * LETTER);

/**
 * @param {number} free the room in the middle of the bar, which no button needs
 * @param {number} commands what the button for the command palette takes there, its gap included
 * @returns {SearchFit} the button is there only beside a field that still says all of what it finds
 */
export function searchFit(free, commands) {
  if (free - commands >= FULL_LABEL_FROM)
    return { kind: "field", width: Math.floor(Math.min(SEARCH.max, free - commands)), commands: true };
  if (free >= SEARCH.min) return { kind: "field", width: Math.floor(Math.min(SEARCH.max, free)), commands: false };
  return free >= SEARCH.icon ? { kind: "icon" } : { kind: "none" };
}

/** A modifier's name in keys.json, and which of them it is; in the order they are written. */
const MODIFIERS = new Map([
  ["ctrl", "control"],
  ["alt", "alt"],
  ["shift", "shift"],
  ["fn", "function"],
  ["cmd", "platform"],
  ["super", "platform"],
  ["win", "platform"],
  ["secondary", "secondary"],
]);
const ORDER = /** @type {const} */ (["control", "alt", "shift", "platform", "function"]);
const MAC = { control: "⌃", alt: "⌥", shift: "⇧", platform: "⌘", function: "Fn" };
const OTHER = { control: "Ctrl", alt: "Alt", shift: "⇧", platform: "Super", function: "Fn" };

/**
 * @param {string} stroke one keystroke as keys.json writes it (`ctrl-shift-k`)
 * @param {boolean} mac
 * @returns {string | null} as Herdr writes it, null when it is not understood
 */
function formatStroke(stroke, mac) {
  // The key may be "-" itself: `ctrl--`.
  const dash = stroke.length > 1 && stroke.endsWith("-");
  const parts = (dash ? stroke.slice(0, -2) : stroke).split("-");
  const key = dash ? "-" : (parts.pop() ?? "");
  if (key === "") return null;
  const held = new Set();
  for (const part of parts) {
    const modifier = MODIFIERS.get(part.toLowerCase());
    if (modifier === undefined) return null;
    held.add(modifier === "secondary" ? (mac ? "platform" : "control") : modifier);
  }
  if (/^[A-Z]$/u.test(key)) held.add("shift");
  const names = mac ? MAC : OTHER;
  const written = key.length === 1 ? key.toUpperCase() : key.charAt(0).toUpperCase() + key.slice(1);
  return [...ORDER.filter((modifier) => held.has(modifier)).map((modifier) => names[modifier]), written].join(
    mac ? "" : " ",
  );
}

/**
 * @param {readonly KeyBinding[]} bindings
 * @param {boolean} mac
 * @param {string} action as keys.json names it
 * @returns {string | null} the keys bound to it, null when none are bound or understood
 */
export function shortcutOf(bindings, mac, action) {
  const bound = bindings.find((binding) => binding.section === "global" && binding.action === action);
  if (bound === undefined) return null;
  const strokes = bound.keys
    .split(/\s+/u)
    .filter(Boolean)
    .map((stroke) => formatStroke(stroke, mac));
  return strokes.length === 0 || strokes.includes(null) ? null : strokes.join(" ");
}
