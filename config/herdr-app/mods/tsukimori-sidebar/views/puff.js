// What a shake of the seed spirit looks like in the lists: every spirit vanishes in a small puff of seeds,
// and the new ones come back from the top of the list down. The forest mod changes the salt the spirits are
// dealt by, which draws every mod again, so the change is noticed here as the list is drawn. The motion is
// native transitions between three draws, and at rest nothing of it is in the tree.

import { h_flex } from "gpui-base";
import { div } from "gpui-kit";
import { SPIRIT_SALT_KEY } from "../flows/keys.js";
import { statusMark } from "./ui.js";

/** @import { Context, Element } from "gpui-kit" */
/** @import { Host, Theme } from "../flows/host-type.js" */

/** How long the seeds hang in the air before anything comes back. */
export const OUT_MS = 260;
/** How long one spirit takes to come back. */
export const BACK_MS = 320;
/** How much later than the one above it a spirit comes back, and the most the last one waits. */
const STAGGER_MS = 45;
const LONGEST_WAIT_MS = 900;
const SEED = 3;

// Where the seeds of a puff are, in px from the middle of the spirit: a loose ring, leaning downwind.
const RING = /** @type {const} */ ([
  [-9, -5],
  [-3, -10],
  [6, -9],
  [10, -1],
  [5, 7],
  [-7, 5],
]);

export class Puff {
  /** @param {Host} host */
  constructor(host) {
    this.host = host;
    /** @type {unknown} the salt the last draw saw; undefined before the first */
    this.salt = undefined;
    /** @type {"out" | "back" | null} null at rest */
    this.pose = null;
    this.shakes = 0; // counted, so a timer of an earlier shake knows it is stale
    this.row = 0;
  }

  /**
   * Call at the start of each draw, before the marks: notices a shake, and counts the rows from the top.
   * @param {Context} cx
   */
  begin(cx) {
    this.row = 0;
    const salt = this.host.shared(SPIRIT_SALT_KEY) ?? null;
    const shaken = this.salt !== undefined && salt !== this.salt;
    this.salt = salt;
    if (!shaken || this.host.checking()) return;
    this.pose = "out";
    this.shakes += 1;
    const shake = this.shakes;
    cx.timer.after(OUT_MS, (later) => {
      if (shake !== this.shakes) return;
      this.pose = "back";
      later.notify();
      later.timer.after(LONGEST_WAIT_MS + BACK_MS, (last) => {
        if (shake !== this.shakes) return;
        this.pose = null;
        last.notify();
      });
    });
  }

  /**
   * @param {string} who the agent's address, or a subagent's id
   * @param {string | null} status
   * @param {Theme} t
   * @param {{ model: string | null, effort: string | null }} [runs] what a subagent runs on
   * @returns {Element} the agent's spirit, and its puff while there is one
   */
  mark(who, status, t, runs) {
    const spirit = statusMark(who, status, runs);
    const { pose } = this;
    if (pose === null) return spirit;
    const delay = Math.min(this.row * STAGGER_MS, LONGEST_WAIT_MS);
    this.row += 1;
    const out = pose === "out";
    const reach = out ? 1 : 1.7;
    return h_flex()
      .id(`puff-${who}`)
      .relative()
      .flex_none()
      .items_center()
      .child(
        div()
          .id(`puff-spirit-${who}`)
          .opacity(out ? 0 : 1)
          .transition("opacity", { duration: BACK_MS, delay, easing: "ease-out" })
          .child(spirit),
      )
      .children(
        RING.map(([dx, dy], i) =>
          div()
            .id(`puff-${who}-${i}`)
            .absolute()
            .left(11 + dx * reach)
            .top(11 + dy * reach)
            .size(SEED)
            .rounded(1)
            .bg(i % 3 === 0 ? t.dim : t.muted)
            .opacity(out ? 1 : 0)
            .transition("left", { duration: BACK_MS, delay, easing: "ease-out" })
            .transition("top", { duration: BACK_MS, delay, easing: "ease-out" })
            .transition("opacity", { duration: BACK_MS, delay, easing: "ease-out" }),
        ),
      );
  }
}
