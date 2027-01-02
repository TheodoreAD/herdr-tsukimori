// The pills that say where a session stands and how much is left: the branch, the toolchains, the model, the
// context, the prompt cache and the account's limits. The panel's header and the status bar draw the same ones; what a
// narrow bar leaves out of one is an option here.

import { h_flex } from "gpui-base";
import { div } from "gpui-kit";
import { isShortWindow, windowWord } from "../core/limits.js";
import { AFTER_GLYPH, battery, fact, glyph, pie } from "./glyphs.js";
import { duration, figure, pillFill, timeColor, valueColor, whole } from "./ui.js";

/** @typedef {import("herdr").HexColour} Colour */
/** @typedef {import("./types.js").Theme} Theme */
/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("./types.js").Facts} Facts */

// Heavier models in warmer colours.
/**
 * @param {Theme} t
 * @param {string} model
 */
const modelColor = (t, model) =>
  /** @type {Record<string, Colour>} */ ({
    haiku: t.dim,
    sonnet: t.ansi2,
    opus: t.ansi3,
    fable: t.ansi1,
    mythos: t.ansi1,
  })[model.split("-")[0]] ?? t.muted;
// How much of something is used up.
/**
 * @param {Theme} t
 * @param {number} used Percent.
 */
const heat = (t, used) => (used >= 80 ? t.ansi1 : used >= 50 ? t.ansi3 : t.ansi2);
// A context costs more as it grows, whatever share of the window it is.
/**
 * @param {Theme} t
 * @param {number} tokens
 */
const contextColor = (t, tokens) =>
  tokens >= 300_000 ? t.ansi1 : tokens >= 150_000 ? t.ansi3 : tokens >= 75_000 ? t.ansi2 : t.muted;
/**
 * @param {number} epoch Seconds.
 * @returns {string} how long until then, without the seconds once there are minutes
 */
export const timeLeft = (epoch) => duration(Math.max(0, epoch - Date.now() / 1000)).replace(/(?<=[a-z])\d\ds$/, "");

/**
 * @param {string} key
 * @param {string} tooltip
 */
export const group = (key, tooltip) => h_flex().id(key).flex_none().gap(AFTER_GLYPH).items_center().tooltip(tooltip);
// Things that belong together, on a ground of their own. Each says what it is itself.
/**
 * @param {Theme} t
 * @param {string} key
 */
export const pill = (t, key) =>
  h_flex()
    .id(key)
    .flex_none()
    .gap(7)
    .items_center()
    .px(5)
    // The text's lines are kept close, and a pill of words alone as high as one with a glyph.
    .line_height(1.45)
    .min_h(17)
    .rounded(4)
    .bg(pillFill(t));
/**
 * @param {Element} mark
 * @param {Colour} color
 * @param {string} text
 */
const pair = (mark, color, text) =>
  h_flex().flex_none().gap(AFTER_GLYPH).items_center().child(mark).child(div().text_color(color).child(text));

/**
 * The branch with what is unpushed and uncommitted.
 * @param {Theme} t
 * @param {Facts} f
 * @param {{ changes?: boolean, shrink?: boolean }} [shown] `changes: false` leaves the counts to the tooltip;
 *   `shrink` cuts a long branch name short where there is no room for it
 * @returns {Element | null} nothing without a branch
 */
export function gitPill(t, f, { changes = true, shrink = false } = {}) {
  if (!f.branch) return null;
  const color = f.dirty ? t.ansi3 : t.ansi2;
  const tip = `Branch ${f.branch}${f.ahead ? `, ${f.ahead} to push` : ""}${f.behind ? `, ${f.behind} to pull` : ""}${f.dirty ? `, ${f.dirty} files changed` : ", clean"}`;
  const name = shrink
    ? h_flex()
        .min_w(0)
        .gap(AFTER_GLYPH)
        .items_center()
        .child(glyph("branch", color))
        .child(div().min_w(0).truncate().text_color(color).child(f.branch))
    : pair(glyph("branch", color), color, f.branch);
  const box = pill(t, "st-git").tooltip(tip).child(name);
  if (shrink) box.flex_shrink(1).min_w(0);
  if (!changes) return box;
  return box
    .when(f.ahead > 0, (el) => el.child(div().flex_none().text_color(color).child(`↑${f.ahead}`)))
    .when(f.behind > 0, (el) => el.child(div().flex_none().text_color(color).child(`↓${f.behind}`)))
    .when(f.dirty > 0, (el) => el.child(div().flex_none().text_color(color).child(`●${f.dirty}`)))
    .when(f.added > 0, (el) => el.child(div().flex_none().text_color(t.ansi2).child(`+${f.added}`)))
    .when(f.removed > 0, (el) => el.child(div().flex_none().text_color(t.ansi1).child(`−${f.removed}`)));
}

/**
 * The version of each toolchain the project uses: its own Python, from its virtual environment, and Node, Rust
 * and Go.
 * @param {Theme} t
 * @param {Facts} f
 * @returns {Element | null} nothing where the folder uses none
 */
export function toolchainsPill(t, f) {
  const known = /** @type {[name: "python" | "node" | "rust" | "go", color: Colour, what: string][]} */ ([
    ["python", t.ansi3, "The Python of the project's virtual environment (.venv)"],
    ["node", t.ansi2, "Node"],
    ["rust", t.ansi1, "Rust"],
    ["go", t.ansi6, "Go"],
  ]).filter(([name]) => f[name]);
  if (!known.length) return null;
  const box = pill(t, "st-toolchains");
  for (const [name, color, what] of known) box.child(fact(`st-${name}`, name, f[name], what, valueColor(t), color));
  return box;
}

/**
 * @param {Theme} t
 * @param {Facts} f
 * @param {{ effort?: boolean }} [shown]
 * @returns {Element | null} nothing without a model
 */
export function modelPill(t, f, { effort = true } = {}) {
  if (!f.model) return null;
  const color = modelColor(t, f.model);
  const box = pill(t, "st-model")
    .tooltip(`Model${f.effort ? ` and effort: ${f.model}, ${f.effort}` : `: ${f.model}`}${f.fast ? ", fast mode" : ""}`)
    .child(div().font_semibold().text_color(color).child(f.model));
  if (effort && f.effort) box.child(pair(glyph("effort", t.ansi3, 10.5), valueColor(t), f.effort));
  if (f.fast) box.child(glyph("fast", t.ansi3, 10.5));
  return box;
}

/**
 * @param {Theme} t
 * @param {Facts} f
 * @returns {Element | null}
 */
export function contextPill(t, f) {
  if (!f.context) return null;
  const color = contextColor(t, f.context);
  const used = f.context_used;
  const share = used == null ? "" : `, ${Math.round(used)}% of the window`;
  return pill(t, "st-context")
    .gap(AFTER_GLYPH)
    .tooltip(`Context: the tokens the last call held${share}`)
    .child(glyph("context", color, 12))
    .child(figure(whole(f.context), valueColor(t)))
    .when(used != null, (el) => el.child(pie(used / 100, color)));
}

/**
 * @param {Theme} t
 * @param {Facts} f
 * @returns {Element | null}
 */
export function cachePill(t, f) {
  if (!f.cache_expires) return null;
  const warm = f.cache_expires > Date.now() / 1000;
  const value = valueColor(t);
  return pill(t, "st-cache")
    .gap(AFTER_GLYPH)
    .tooltip("Prompt cache: how long it lasts without another call")
    .child(glyph(warm ? "cache" : "cold", warm ? t.ansi3 : t.ansi6))
    .child(warm ? figure(timeLeft(f.cache_expires), value) : div().text_color(value).child("cold"));
}

const SAID_LONG_AGO = 120; // seconds, from when on a limit's tooltip says how old it is

/**
 * One window of a limit: its glyph, a battery of what is left and, unless left out, the time until it
 * resets. The tooltip says both in words.
 * @param {Theme} t
 * @param {object} window
 * @param {string} window.key the element's id
 * @param {number} window.minutes how long it is
 * @param {number} window.used percent
 * @param {number} window.resets epoch seconds
 * @param {string} [window.of] what it is a limit of
 * @param {{ resets?: boolean, whose?: string, said?: number | null }} [shown] `whose` names the program in the
 *   tooltip, and `said` when it said so
 * @returns {Element}
 */
export function limitWindow(t, { key, minutes, used, resets, of }, shown = {}) {
  const rest = 100 - used;
  const what = `${windowWord(minutes)} limit${of ? ` of ${of}` : ""}`;
  const age = shown.said ? Date.now() / 1000 - shown.said : 0;
  const said = age >= SAID_LONG_AGO ? `, as it said ${duration(age).replace(/(?<=[a-z])\d\ds$/, "")} ago` : "";
  const whose = shown.whose ? `${shown.whose}: ` : "";
  const box = group(key, `${whose}${rest}% of the ${what} is left${said}; it resets in ${timeLeft(resets)}`)
    .child(glyph(isShortWindow(minutes) ? "five_hour" : "seven_day", timeColor(t)))
    .child(battery(rest / 100, heat(t, used)));
  if (shown.resets !== false) box.child(figure(timeLeft(resets), valueColor(t)));
  return box;
}
