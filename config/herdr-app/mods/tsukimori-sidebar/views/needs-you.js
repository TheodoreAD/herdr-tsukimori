// What waits for the person, above every list and in each tab: a heading and a row for each question or open
// dialog. A click shows the session it came from. With nothing waiting nothing is drawn. What is listed and
// in what order is core/needs-you.js.

import { h_flex, v_flex } from "gpui-base";
import { div } from "gpui-kit";
import { formatAge, rowName } from "../core/agents.js";
import { needsYou } from "../core/needs-you.js";
import { QUESTIONS_KEY } from "../flows/keys.js";
import { badge, icon, ROW_HEIGHT, TEXT } from "./ui.js";

/** @import { Element } from "gpui-kit" */
/** @import { Need } from "../core/needs-you.js" */
/** @import { Host, Theme } from "../flows/host-type.js" */
/** @import { createSidebar, SidebarModel } from "../flows/sidebar.js" */
/** @import { AgentsPanel } from "./agents.js" */
/** @import { Puff } from "./puff.js" */

/** Two lines of text. */
const NEED_HEIGHT = 40;
/** How many show before "more", so the lists below keep their room. */
export const NEEDS_SHOWN = 4;

export class NeedsYouPanel {
  /**
   * @param {Host} host
   * @param {ReturnType<typeof createSidebar>} sidebar
   * @param {AgentsPanel} agents
   * @param {Puff} puff
   */
  constructor(host, sidebar, agents, puff) {
    this.host = host;
    this.sidebar = sidebar;
    this.agents = agents;
    this.puff = puff;
    this.folded = false;
    this.all = false;
  }

  /**
   * @param {Need} need
   * @param {SidebarModel} model
   * @param {Theme} t
   * @returns {Element}
   */
  row(need, model, t) {
    const agent = model.agents.all.find((one) => one.address === need.address);
    return h_flex()
      .id(need.id)
      .h(NEED_HEIGHT)
      .flex_none()
      .px(6)
      .gap(6)
      .items_center()
      .rounded(6)
      .tooltip(need.tooltip)
      .when(agent !== undefined, (el) =>
        el
          .cursor_pointer()
          .hover((s) => s.bg(t.hover))
          .on_click((_event, cx) => {
            if (agent !== undefined) this.agents.show(agent);
            cx.notify();
          }),
      )
      .child(this.puff.mark(need.address ?? need.id, "blocked", t))
      .child(
        v_flex()
          .flex_1()
          .min_w(0)
          .child(div().truncate().text_size(TEXT.body).text_color(t.foreground).child(need.text))
          .child(
            div()
              .truncate()
              .text_size(TEXT.caption)
              .text_color(need.urgent ? (t.blocked ?? t.muted) : t.dim)
              .child(need.under),
          ),
      )
      .child(
        div()
          .flex_none()
          .text_size(TEXT.caption)
          .text_color(t.dim)
          .child(need.at === null ? "" : formatAge(this.host.now() - need.at)),
      );
  }

  /**
   * @param {SidebarModel} model
   * @param {Theme} t
   * @param {{ dialogs: boolean }} how whether the agents that stand still at a dialog belong here
   * @returns {Element[]} nothing when nothing waits
   */
  render(model, t, { dialogs }) {
    const view = model.agents;
    const needs = needsYou(this.host.shared(QUESTIONS_KEY), view.all, {
      dialogs,
      nameOf: (agent) => rowName(agent, view.label(agent), this.sidebar.settings().agentName),
      since: (address) => this.sidebar.agentSince(address),
    });
    if (needs.length === 0) return [];
    const shown = this.folded ? [] : this.all ? needs : needs.slice(0, NEEDS_SHOWN);
    const heading = h_flex()
      .id("needs-you-heading")
      .h(ROW_HEIGHT)
      .flex_none()
      .px(6)
      .gap(6)
      .items_center()
      .rounded(6)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_event, cx) => {
        this.folded = !this.folded;
        cx.notify();
      })
      .child(icon(this.folded ? "chevron-right" : "chevron-down", 12).text_color(t.dim))
      .child(
        div()
          .text_size(TEXT.caption)
          .font_medium()
          .text_color(t.blocked ?? t.foreground)
          .child("NEEDS YOU"),
      )
      .child(badge(needs.length, t))
      .child(div().flex_1().h(1).bg(t.border));
    const rest = needs.length - NEEDS_SHOWN;
    return [
      v_flex()
        .id("needs-you")
        .flex_none()
        .max_h("50%")
        .overflow_y_scroll()
        .px(4)
        .pb(4)
        .mb(4)
        .gap(1)
        .border_b(1)
        .border_color(t.border)
        .child(heading)
        .children(shown.map((need) => this.row(need, model, t)))
        .when(!this.folded && rest > 0, (el) =>
          el.child(
            h_flex()
              .id("needs-you-more")
              .h(ROW_HEIGHT)
              .flex_none()
              .pl(42)
              .items_center()
              .rounded(6)
              .cursor_pointer()
              .text_size(TEXT.caption)
              .text_color(t.dim)
              .hover((s) => s.bg(t.hover))
              .on_click((_event, cx) => {
                this.all = !this.all;
                cx.notify();
              })
              .child(this.all ? "Show fewer" : `+${rest} more`),
          ),
        ),
    ];
  }
}
