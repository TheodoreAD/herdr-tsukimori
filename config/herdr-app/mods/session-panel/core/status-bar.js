// What the status bar says and what of it fits: the focused session's facts from what Claude Code told a
// status line script, the account's limits program by program, the keys that open the command palette, and
// which parts a narrow bar leaves out. Pure, so each is a table of cases.

import { isRecord } from "../shared/json.js";
import { limitsOf } from "./facts.js";
import { modelName } from "./present.js";
import { asRecord } from "./python.js";

/** @import { Json } from "./types.js" */

/**
 * How the focused session stands. Each field is there only when it is known.
 * @typedef {object} Standing
 * @property {string} [model]
 * @property {string} [effort]
 * @property {boolean} [fast]
 * @property {number} [context]
 * @property {number | null} [context_used]
 * @property {number} [cache_expires] epoch seconds
 * @property {string} [branch]
 * @property {number} [ahead]
 * @property {number} [behind]
 * @property {number} [dirty]
 * @property {number} [added]
 * @property {number} [removed]
 */

/** @typedef {{ name: "five_hour" | "seven_day", used: number, resets: number }} LimitWindow */

/**
 * One program's limits.
 * @typedef {object} ProgramLimits
 * @property {string} key
 * @property {string} name for people
 * @property {string} icon its logo, a path under Herdr's folder
 * @property {boolean} tint whether the logo is one colour, to be drawn in the text's
 * @property {LimitWindow[]} windows
 */

/** @param {unknown} value */
const text = (value) => (typeof value === "string" && value !== "" ? value : null);
/** @param {unknown} value */
const count = (value) => (typeof value === "number" && value > 0 ? value : null);

/** @param {string} id a model's id, `claude-opus-5-6` or with a `[1m]` after it */
const shortModel = (id) => modelName(id.replace(/\[[^\]]*\]$/u, ""));

/**
 * @param {Json} said what a status line script saved of the session, `{}` when nothing was
 * @returns {Standing}
 */
export function savedStanding(said) {
  /** @type {Standing} */
  const found = {};
  const model = text(asRecord(said.model).id);
  if (model !== null) found.model = shortModel(model);
  const effort = text(asRecord(said.effort).level);
  if (effort !== null) found.effort = effort;
  if (said.fast_mode === true) found.fast = true;
  const window = asRecord(said.context_window);
  const context = count(window.total_input_tokens);
  if (context !== null) {
    found.context = context;
    found.context_used = typeof window.used_percentage === "number" ? window.used_percentage : null;
  }
  const expires = count(asRecord(said.prompt_cache).expires_at);
  if (expires !== null) found.cache_expires = expires;
  return found;
}

/**
 * @param {Standing} standing
 * @param {unknown} runsOn what herdr-sessions says the terminal's session runs on: `{ model, effort }`
 * @returns {Standing} with that model and effort where no saved input named a model
 */
export function withModel(standing, runsOn) {
  if (standing.model !== undefined || !isRecord(runsOn)) return standing;
  const model = text(runsOn.model);
  if (model === null) return standing;
  const effort = text(runsOn.effort);
  return { ...standing, model: shortModel(model), ...(effort === null ? {} : { effort }) };
}

/**
 * The limits of every program that says them, a list so that another program is one more entry. Only Claude
 * Code says any yet.
 * @param {Json | null} newest the newest saved status line input of any session
 * @param {number} now seconds since 1970
 * @returns {ProgramLimits[]}
 */
export function programLimits(newest, now) {
  const found = limitsOf(newest ?? {}, null, now);
  const windows = /** @type {const} */ (["five_hour", "seven_day"]).flatMap((name) => {
    const window = found[name];
    return isRecord(window) ? [{ name, used: Number(window.used), resets: Number(window.resets) }] : [];
  });
  return windows.length === 0
    ? []
    : [{ key: "claude", name: "Claude", icon: "icons/claude.svg", tint: false, windows }];
}

const KEY_NAMES = new Map([
  ["escape", "Esc"],
  ["pageup", "Page Up"],
  ["pagedown", "Page Down"],
]);
const HELD = /** @type {const} */ (["control", "alt", "shift", "platform", "function"]);
const HELD_AS = new Map([
  ["ctrl", "control"],
  ["alt", "alt"],
  ["shift", "shift"],
  ["fn", "function"],
  ["cmd", "platform"],
  ["super", "platform"],
  ["win", "platform"],
]);
const PC = { control: "Ctrl", alt: "Alt", shift: "⇧", platform: "Super", function: "Fn" };
const MAC = { control: "⌃", alt: "⌥", shift: "⇧", platform: "⌘", function: "Fn" };

/**
 * A key binding as a person reads it: `secondary-shift-p` is `Ctrl ⇧ P`, on a Mac `⌘⇧P`.
 * @param {string} binding as keys.json writes it, strokes apart by spaces
 * @param {boolean} mac
 * @returns {string} empty when nothing is bound
 */
export function shortcutLabel(binding, mac) {
  const strokes = binding.split(/\s+/u).filter(Boolean);
  return strokes
    .map((stroke) => {
      // A `-` between two characters parts the stroke; one at its end is the minus key.
      const parts = stroke.split(/(?<=.)-(?=.)/u);
      const key = parts.pop() ?? "";
      const held = new Set(
        parts.map((part) => (part === "secondary" ? (mac ? "platform" : "control") : HELD_AS.get(part.toLowerCase()))),
      );
      // A capital letter is the letter with shift.
      if (/^[A-Z]$/u.test(key)) held.add("shift");
      const name = KEY_NAMES.get(key.toLowerCase()) ?? `${key.charAt(0).toUpperCase()}${key.slice(1)}`;
      return [...HELD.filter((mod) => held.has(mod)).map((mod) => (mac ? MAC : PC)[mod]), name].join(mac ? "" : " ");
    })
    .join(", ");
}

/**
 * What the bar has to show, as the lengths of its words.
 * @typedef {object} BarContent
 * @property {string} [machine]
 * @property {string} [branch]
 * @property {number[]} [changes] the length of each count beside the branch
 * @property {string} [model]
 * @property {string} [effort]
 * @property {boolean} [fast]
 * @property {string} [context] the tokens as drawn
 * @property {string} [cache] the time left, as drawn
 * @property {string} [need] the whole of "3 need you"
 * @property {string[][]} [limits] for each program, the time to each window's reset as drawn
 * @property {string} [hint]
 */

/**
 * The parts that can be left out, the first to go first. The branch is never left out, only cut short.
 */
export const DROP_ORDER = /** @type {const} */ ([
  "hint",
  "cache",
  "resets",
  "effort",
  "changes",
  "context",
  "model",
  "limits",
  "need",
]);

/** @typedef {Record<(typeof DROP_ORDER)[number], boolean>} Shown */

// Estimates in the layout's px, at the bar's 11 px monospace: a mod cannot ask an element how wide it came out.
const CHAR = 6.7;
const EDGE = 20; // the bar's own padding
const MIDDLE = 12; // between its two halves
const BETWEEN = 6; // between two pills
const PILL = 14; // a pill's padding
const MARK = 14; // a glyph and the space after it
const PART = 8; // between two parts of one pill
/** A branch or machine name is cut to this many characters before anything else gives way to it. */
const NAME_KEPT = 14;

/** @param {string} word */
const wide = (word) => word.length * CHAR;

/**
 * @param {BarContent} c
 * @param {Shown} shown
 * @returns {number} about how wide the bar's parts are together
 */
export function barWidth(c, shown) {
  /** @type {number[]} */
  const pills = [];
  if (c.machine !== undefined) pills.push(PILL + Math.min(c.machine.length, NAME_KEPT) * CHAR);
  if (c.branch !== undefined) {
    const changes = shown.changes ? (c.changes ?? []).reduce((sum, length) => sum + PART + length * CHAR, 0) : 0;
    pills.push(PILL + MARK + Math.min(c.branch.length, NAME_KEPT) * CHAR + changes);
  }
  if (shown.model && c.model !== undefined) {
    const effort = shown.effort && c.effort !== undefined ? PART + MARK + wide(c.effort) : 0;
    pills.push(PILL + wide(c.model) + effort + (c.fast ? PART + MARK : 0));
  }
  if (shown.context && c.context !== undefined) pills.push(PILL + MARK + wide(c.context) + MARK);
  if (shown.cache && c.cache !== undefined) pills.push(PILL + MARK + wide(c.cache));
  if (shown.need && c.need !== undefined) pills.push(PILL + wide(c.need));
  if (shown.limits)
    for (const windows of c.limits ?? []) {
      const each = windows.map((resets) => PART + 2 * MARK + (shown.resets ? 3 + wide(resets) : 0));
      pills.push(PILL + MARK + each.reduce((sum, width) => sum + width, 0));
    }
  if (shown.hint && c.hint !== undefined) pills.push(wide(c.hint));
  return EDGE + MIDDLE + pills.reduce((sum, width) => sum + width, 0) + BETWEEN * Math.max(0, pills.length - 1);
}

/**
 * @param {number} width the bar's, in the layout's px
 * @param {BarContent} content
 * @returns {Shown} what is drawn at that width
 */
export function fitBar(width, content) {
  const shown = /** @type {Shown} */ (Object.fromEntries(DROP_ORDER.map((part) => [part, true])));
  for (const part of DROP_ORDER) {
    if (barWidth(content, shown) <= width) break;
    shown[part] = false;
  }
  return shown;
}
