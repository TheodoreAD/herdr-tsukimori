// The sidebar's top row, its first block: the fold button, Spaces and Agents, the menu and a new space. On
// a rail it is the fold button alone. What does not fit beside macOS' window buttons is left to the lists
// under it (core/top-row.js decides, for both).

import { h_flex } from "gpui-base";
import { div } from "gpui-kit";
import { listedAgents } from "../core/agents.js";
import { liveChildren, parseTerminals } from "../core/terminals.js";
import { EDGE } from "../core/top-row.js";
import { RowParts } from "./row-parts.js";

/** @import { AsyncContext, Context, Element } from "gpui-kit" */
/** @import { Host } from "../flows/host-type.js" */

export class TopRowView {
  /** @param {Host} host */
  constructor(host) {
    this.host = host;
    this.parts = new RowParts(host);
  }

  /** @param {AsyncContext} _cx */
  init(_cx) {}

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
    const agents = listedAgents(liveChildren(parseTerminals(host.terminals())), host.agents()).length;
    return row
      .pl(plan.inset)
      .pr(EDGE)
      .gap(4)
      .child(parts.foldButton(t, false))
      .child(plan.tabs ? parts.tabs(t, agents) : div().flex_1())
      .children(parts.buttons(t));
  }
}
