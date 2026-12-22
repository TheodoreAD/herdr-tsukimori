// The header's two rows: what the session did and where it stands, then what it runs on and what is
// running out. The service's `facts` says what is known; the rest simply isn't there. Where the layout has
// the status bar, how the session stands and how much is left are there instead (views/pills.js draws
// them in both places).
//
// Everything stands in a pill with what it belongs to. Numbers have one colour and their units a
// fainter one, so colour is left to mean something: in a glyph, the model's name and git.

import { h_flex, v_flex } from "gpui-base";
import { div } from "gpui-kit";
import { fact, monoFont } from "./glyphs.js";
import { cachePill, contextPill, gitPill, group, limitWindow, modelPill, pill } from "./pills.js";
import { duration, figure, input, kindColor, price, timeColor, tint, total, valueColor, whole } from "./ui.js";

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
      : "Cost: the session's, as Claude Code reckons it";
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

/**
 * @param {Element} row
 * @param {Theme} t
 * @param {Facts} f
 */
function toolchains(row, t, f) {
  const known = /** @type {[name: "python" | "node" | "rust" | "go", color: Colour, what: string][]} */ ([
    ["python", t.ansi3, "The project's Python"],
    ["node", t.ansi2, "Node"],
    ["rust", t.ansi1, "Rust"],
    ["go", t.ansi6, "Go"],
  ]).filter(([name]) => f[name]);
  if (!known.length) return;
  const box = pill(t, "p-toolchains");
  for (const [name, color, what] of known) box.child(fact(`st-${name}`, name, f[name], what, valueColor(t), color));
  row.child(box);
}

// What it runs on and what is running out, a pill each: the model, the context filling, the cache cooling, the
// limits draining.
/**
 * @param {Element} row
 * @param {Theme} t
 * @param {Facts} f
 */
function standing(row, t, f) {
  for (const box of [modelPill(t, f), contextPill(t, f), cachePill(t, f)]) if (box) row.child(box);
  const limits = /** @type {const} */ (["five_hour", "seven_day"]).filter((name) => f.limits?.[name]);
  if (!limits.length) return;
  const box = pill(t, "p-limits");
  for (const name of limits) box.child(limitWindow(t, { key: `st-${name}`, name, ...f.limits[name] }));
  row.child(box);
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
  row
    .child(
      pill(t, "s-input")
        .flex_shrink(1)
        .min_w(0)
        .flex_wrap()
        .child(fact("s-in", "up", figure(whole(input(k)), value), "Tokens read, cached or not", value, t.dim))
        .child(
          kind(
            "s-cached",
            tint(t.ansi4, "70") ?? t.dim,
            k.read,
            "cached",
            "Read back from the prompt cache, the cheap way",
          ),
        )
        .child(kind("s-stored", t.ansi5, k.write, "stored", "Read and saved to the prompt cache, for later calls"))
        .child(kind("s-new", t.ansi3, k.in, "new", "Read at full price and not cached")),
    )
    .child(
      pill(t, "s-output").child(
        fact("s-out", "down", figure(whole(k.out), value), "Tokens written by the model", value, t.ansi2),
      ),
    );
}

/**
 * @param {Theme} t
 * @param {import("./types.js").SessionData} d
 * @param {{ standingShown?: boolean }} [options] false leaves out what the status bar shows: git, the model,
 *   the context, the cache and the limits
 */
export function headerRows(t, d, { standingShown = true } = {}) {
  const f = d.facts ?? {};
  const work = line("st-work");
  spent(work, t, f);
  done(work, t, d);
  const branch = standingShown ? gitPill(t, f) : null;
  if (branch) work.child(branch);
  toolchains(work, t, f);
  const spend = line("st-spend");
  if (standingShown) standing(spend, t, f);
  tokens(spend, t, d.tokens);
  return v_flex()
    .id("session-status")
    .flex_none()
    .gap(5)
    .px(12)
    .pb(7)
    .border_b(1)
    .border_color(t.border)
    .font_family(monoFont())
    .text_size(10.5)
    .child(work)
    .child(spend);
}
