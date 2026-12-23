// The sidebar's top row, its first block: the fold button and the three views of the list. On a rail it is
// the fold button alone. What does not fit beside macOS' window buttons is left to the lists under it
// (core/top-row.js decides, for both).

import { h_flex } from "gpui-base";
import { div } from "gpui-kit";
import { anyoneWaits } from "../core/agents.js";
import { EDGE } from "../core/top-row.js";
import { readSessions } from "../flows/sessions.js";
import { readSettings } from "../flows/settings-file.js";
import { RowParts } from "./row-parts.js";

/** @import { AsyncContext, Context, Element } from "gpui-kit" */
/** @import { Words } from "../core/top-row.js" */
/** @import { Host, Theme } from "../flows/host-type.js" */

export class TopRowView {
  /** @param {Host} host */
  constructor(host) {
    this.host = host;
    this.parts = new RowParts(host);
  }

  /** @param {AsyncContext} cx */
  init(cx) {
    if (this.host.checking()) return;
    // Where the list starts before anybody chose a view is a setting.
    cx.spawn(async (inner) => {
      this.parts.settings = await readSettings(this.host);
      inner.notify();
    });
  }

  /**
   * @param {Theme} t
   * @param {Words} words
   * @returns {Element}
   */
  views(t, words) {
    const { listed, children, asking } = readSessions(this.host);
    return this.parts.views(t, words, anyoneWaits({ agents: listed, children, asking }));
  }

  /**
   * @param {Context} _cx
   * @returns {Element}
   */
  render(_cx) {
    const { host, parts } = this;
    const t = host.theme();
    const plan = parts.plan();
    const row = h_flex().id("sidebar-top").size_full().items_center().bg(t.chrome).border_b(1).border_color(t.border);
    if (plan.rail) {
      row.justify_center();
      return plan.toggle ? row.child(parts.foldButton(t, true)) : row;
    }
    return row
      .pl(plan.inset)
      .pr(EDGE)
      .gap(4)
      .child(parts.foldButton(t, false))
      .child(plan.views === null ? div().flex_1() : this.views(t, plan.views));
  }
}
