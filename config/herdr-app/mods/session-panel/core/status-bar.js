// What the status bar says and what of it fits: the focused session's facts from what Claude Code told a
// status line script, and which parts a narrow bar leaves out. Pure, so each is a table of cases.

import { isRecord } from "../shared/json.js";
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
 * @property {string} [python]
 * @property {string} [node]
 * @property {string} [rust]
 * @property {string} [go]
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
 * @param {import("./types.js").LastCall | null} last the newest call to the model a session's file holds
 * @returns {Standing}
 */
export function lastStanding(last) {
  if (last === null) return {};
  return {
    ...(last.model ? { model: shortModel(last.model) } : {}),
    ...(last.effort ? { effort: last.effort } : {}),
    ...(last.context > 0
      ? { context: last.context, context_used: last.window ? (100 * last.context) / last.window : null }
      : {}),
    ...(last.at !== null && last.cache_seconds !== null ? { cache_expires: last.at + last.cache_seconds } : {}),
  };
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
 * What the bar has to show, as the lengths of its words.
 * @typedef {object} BarContent
 * @property {string} [machine]
 * @property {string} [branch]
 * @property {number[]} [changes] the length of each count beside the branch
 * @property {string[]} [tools] the version of each toolchain
 * @property {string} [model]
 * @property {string} [effort]
 * @property {boolean} [fast]
 * @property {string} [context] the tokens as drawn
 * @property {string} [cache] the time left, as drawn
 * @property {string} [need] the whole of "3 need you"
 * @property {string} [desk] how many questions wait on the decision page, as drawn
 * @property {string[][]} [limits] for each program, the time to each window's reset as drawn; the program whose
 *   limits matter most here comes first
 */

/**
 * The parts that can be left out, the first to go first. The branch is never left out, only cut short. `others`
 * are the limits of every program but the first, and `otherResets` the times beside them.
 */
export const DROP_ORDER = /** @type {const} */ ([
  "otherResets",
  "tools",
  "cache",
  "resets",
  "effort",
  "others",
  "changes",
  "context",
  "model",
  "limits",
  "need",
  "desk",
]);

/** @typedef {Record<(typeof DROP_ORDER)[number], boolean>} Shown */

// Estimates in the layout's px, at the bar's 11 px monospace: a mod cannot ask an element how wide it came out.
const CHAR = 6.7;
const EDGE = 20; // the bar's own padding
const MIDDLE = 12; // between its two halves
const BETWEEN = 6; // between two pills
const PILL = 10; // a pill's padding
const MARK = 14; // a glyph and the space after it
const PART = 7; // between two parts of one pill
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
  if (shown.tools && c.tools?.length)
    pills.push(PILL + c.tools.reduce((sum, version) => sum + MARK + wide(version), 0) + PART * (c.tools.length - 1));
  if (shown.model && c.model !== undefined) {
    const effort = shown.effort && c.effort !== undefined ? PART + MARK + wide(c.effort) : 0;
    pills.push(PILL + wide(c.model) + effort + (c.fast ? PART + MARK : 0));
  }
  if (shown.context && c.context !== undefined) pills.push(PILL + MARK + wide(c.context) + MARK);
  if (shown.cache && c.cache !== undefined) pills.push(PILL + MARK + wide(c.cache));
  if (shown.need && c.need !== undefined) pills.push(PILL + wide(c.need));
  if (shown.desk && c.desk !== undefined) pills.push(PILL + wide(c.desk));
  if (shown.limits)
    for (const [at, windows] of (c.limits ?? []).entries()) {
      if (at > 0 && !shown.others) break;
      const timed = shown.resets && (at === 0 || shown.otherResets);
      const each = windows.map((resets) => PART + 2 * MARK + (timed ? 3 + wide(resets) : 0));
      pills.push(PILL + MARK + each.reduce((sum, width) => sum + width, 0));
    }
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
