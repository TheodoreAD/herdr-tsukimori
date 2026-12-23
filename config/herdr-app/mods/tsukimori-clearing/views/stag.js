// The stag and what grows where he treads, as a view of its own, so that his steps redraw nothing else of
// the scene. It ticks only while something moves, and not while nobody can see it. The scene calls him by
// its properties, the only thing a parent can hand to a view inside it.

import { div, View } from "gpui-kit";
import { grown, isOver, isStill, plan, stagAt, TICK_MS } from "../core/walk.js";
import { isSeen } from "../flows/toggle.js";
import { brush, HIGH, WIDE } from "./draw.js";

/** @import { Host } from "../flows/host-type.js" */
/** @typedef {`flowers-${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`} Flowers */

/**
 * @typedef {object} Call
 * @property {Host} host
 * @property {number} pixel how large a pixel of the landscape is
 * @property {number} call goes up by one each time he is called; 0 clears the meadow
 * @property {number} left the edges of what shows, in pixels of the landscape
 * @property {number} right
 * @property {number} y where he treads
 */

const HIDDEN_MS = 2000; // how often to look whether the scene shows again
const HALF = 37; // of his picture's width

export class Stag extends View {
  /**
   * @param {unknown} props a Call
   * @param {import("gpui-kit").AsyncContext} cx
   */
  init(props, cx) {
    this.cx = cx;
    this.asked = /** @type {Call} */ (props);
    /** @type {import("../core/walk.js").Walk | null} */
    this.walk = null;
    this.tick = 0;
    this.ticking = false;
  }

  /** @param {unknown} props a Call */
  update(props) {
    const before = this.asked?.call;
    const asked = /** @type {Call} */ (props);
    const { call, left, right, y } = asked;
    this.asked = asked;
    if (call === before) return;
    if (call === 0) {
      this.walk = null;
      return;
    }
    // One walk at a time. The next goes the other way.
    if (this.walk !== null && stagAt(this.walk, this.tick) !== null) return;
    this.walk = plan(left, right, y, call % 2 === 1);
    this.tick = 0;
    this.next();
  }

  next() {
    if (this.ticking || this.walk === null || this.asked === undefined) return;
    this.ticking = true;
    // Hidden, time stands still: he goes on where he was.
    const seen = isSeen(this.asked.host);
    this.cx?.timer.after(seen ? TICK_MS : HIDDEN_MS, (cx) => {
      this.ticking = false;
      if (this.walk === null) return;
      if (seen) {
        const still = isStill(this.walk, this.tick);
        this.tick += 1;
        if (isOver(this.walk, this.tick)) this.walk = null;
        if (!still) cx.notify();
      }
      this.next();
    });
  }

  render() {
    const { walk, tick, asked } = this;
    if (walk === null || asked === undefined) return div().id("stag-stage");
    const { px, sprite } = brush(asked.pixel, asked.host.look());
    const patches = walk.patches.flatMap((patch, i) => {
      const step = grown(walk, patch, tick);
      const name = /** @type {Flowers} */ (`flowers-${patch.kind}`);
      return step < 0 ? [] : [{ y: patch.y, el: sprite(`patch-${i}`, name, patch.x, patch.y, { frame: step }) }];
    });
    const behind = patches.filter((patch) => patch.y < walk.y).map(({ el }) => el);
    const before = patches.filter((patch) => patch.y >= walk.y).map(({ el }) => el);
    const at = stagAt(walk, tick);
    const stands = walk.right ? "stag-stand" : "stag-stand-left";
    const walks = walk.right ? "stag" : "stag-left";
    const he =
      at === null
        ? []
        : at.resting
          ? [sprite("stag-stands", stands, at.x + HALF, walk.y + 2, { ms: 600 })]
          : [sprite("stag", walks, at.x + HALF, walk.y + 2, { frame: at.frame })];
    return div()
      .id("stag-stage")
      .absolute()
      .left(0)
      .top(0)
      .w(px(WIDE))
      .h(px(HIGH))
      .children([...behind, ...he, ...before]);
  }
}
