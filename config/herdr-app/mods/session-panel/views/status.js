// The header's pills: what the session did, on one row. The service's `facts` says what is known; the rest
// simply isn't there. Without the status bar in the layout there is a second row for how the session stands
// and how much is left, which are the bar's otherwise (views/pills.js draws them in both places).
//
// Everything stands in a pill with what it belongs to. Numbers have one colour and their units a
// fainter one, so colour is left to mean something: in a glyph, the model's name and git.

import { h_flex, v_flex } from "gpui-base";
import { div } from "gpui-kit";
import { SIZE } from "../shared/type-scale.js";
import { fact, monoFont } from "./glyphs.js";
import { cachePill, contextPill, gitPill, group, limitWindow, modelPill, pill, toolchainsPill } from "./pills.js";
import { duration, figure, fresh, kindColor, price, timeColor, tint, total, valueColor, whole } from "./ui.js";

/** @typedef {import("herdr").HexColour} Colour */
/** @typedef {import("./types.js").Theme} Theme */
/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("./types.js").Facts} Facts */

/** @param {string} key */
const line = (key) => h_flex().id(key).flex_wrap().items_center().gap_x(6).gap_y(4);

/**
 * @param {Element} row
 * @param {Theme} t
 * @param {Facts} f
 */
function spent(row, t, f) {
  if (!f.seconds && !(f.usd > 0)) return;
  const box = pill(t, "p-spent");
  const value = valueColor(t);
  if (f.seconds)
    box.child(
      fact(
        "st-time",
        "time",
        figure(duration(f.seconds), value),
        "Wall clock: from the first prompt to the latest work",
        value,
        timeColor(t),
      ),
    );
  if (f.api_seconds)
    box.child(
      fact(
        "st-agent-time",
        "agent_time",
        figure(duration(f.api_seconds), value),
        "Agent time: the part spent waiting on the model",
        value,
        timeColor(t),
      ),
    );
  if (f.usd > 0) {
    const tip = f.usd_estimated
      ? "Cost: the session at the API's list prices, worked out from the transcript"
      : "Cost: the session's, as the program itself reckons it";
    box.child(group("st-cost", tip).child(price(t, f.usd)));
  }
  row.child(box);
}

/**
 * @param {Element} row
 * @param {Theme} t
 * @param {import("./types.js").SessionData} d
 */
function done(row, t, d) {
  const box = pill(t, "p-done");
  const value = valueColor(t);
  /**
   * @param {string} key
   * @param {string} name
   * @param {number} n
   * @param {string} tooltip
   * @param {Colour} color
   */
  const some = (key, name, n, tooltip, color) => {
    if (n > 0) box.child(fact(key, name, String(n), tooltip, value, color));
  };
  some("s-prompts", "prompt", d.prompts, "Prompts", t.dim);
  some("s-agents", "agent", d.totals.subagents, "Subagents", kindColor(t, "agent"));
  some("s-commands", "terminal", d.totals.commands, "Commands run in a terminal", kindColor(t, "shell"));
  some("s-files", "edit", d.totals.files, "Files changed", kindColor(t, "edit"));
  some("s-calls", "tool", d.totals.calls, "Tool calls, not counting the subagents' own", kindColor(t, "other"));
  row.child(box);
}

// Where it works, what it runs on and what is running out, a pill each: the branch, the toolchains, the model,
// the context filling, the cache cooling, the limits draining.
/**
 * @param {Theme} t
 * @param {Facts} f
 * @returns {Element}
 */
function standing(t, f) {
  const row = line("st-standing");
  for (const box of [gitPill(t, f), toolchainsPill(t, f), modelPill(t, f), contextPill(t, f), cachePill(t, f)])
    if (box) row.child(box);
  const limits = /** @type {const} */ ([
    ["five_hour", 300],
    ["seven_day", 10_080],
  ]).filter(([name]) => f.limits?.[name]);
  if (!limits.length) return row;
  const box = pill(t, "p-limits");
  for (const [name, minutes] of limits) box.child(limitWindow(t, { key: `st-${name}`, minutes, ...f.limits[name] }));
  return row.child(box);
}

// What the model has read, and what it has written. Each kind of input has a colour of its own.
/**
 * @param {Element} row
 * @param {Theme} t
 * @param {import("./types.js").Tokens} k
 */
function tokens(row, t, k) {
  if (!total(k)) return;
  const value = valueColor(t);
  /**
   * @param {string} key
   * @param {Colour} color
   * @param {number} n
   * @param {string} word
   * @param {string} tooltip
   */
  const kind = (key, color, n, word, tooltip) =>
    group(key, tooltip)
      .child(div().w(6).h(6).rounded(3).bg(color))
      .child(figure(whole(n), value))
      .child(div().text_color(t.dim).child(word));
  const cached = tint(t.ansi4, "70") ?? t.dim;
  row.child(
    pill(t, "p-tokens")
      .flex_shrink(1)
      .min_w(0)
      .flex_wrap()
      .child(fact("s-in", "up", figure(whole(fresh(k)), value), "Tokens in: stored and new together", value, t.dim))
      .child(fact("s-out", "down", figure(whole(k.out), value), "Tokens written by the model", value, t.ansi2))
      .child(kind("s-stored", t.ansi5, k.write, "stored", "Read and saved to the prompt cache, for later calls"))
      .child(kind("s-new", t.ansi3, k.in, "new", "Read at full price and not cached"))
      .child(kind("s-cached", cached, k.read, "cached", "Read back from the prompt cache at every call, cheaply")),
  );
}

/**
 * @param {Theme} t
 * @param {import("./types.js").SessionData} d
 * @param {{ standingShown?: boolean }} [options] false leaves out what the status bar shows: git, the
 *   toolchains, the model, the context, the cache and the limits
 */
export function headerRows(t, d, { standingShown = true } = {}) {
  const f = d.facts ?? {};
  const work = line("st-work");
  spent(work, t, f);
  done(work, t, d);
  tokens(work, t, d.tokens);
  return v_flex()
    .id("session-status")
    .flex_none()
    .gap(5)
    .px(12)
    .pb(7)
    .border_b(1)
    .border_color(t.border)
    .font_family(monoFont())
    .text_size(SIZE.small)
    .child(work)
    .when(standingShown, (el) => el.child(standing(t, f)));
}
