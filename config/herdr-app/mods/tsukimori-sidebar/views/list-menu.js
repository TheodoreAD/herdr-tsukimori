// The sidebar's menu: the order of the list on show, with a tick at the current one, and a new project.
// It is a popup, another copy of this mod, handed the tab it was opened from; what it chooses is written to
// shared values, which the lists read. A choice closes it, and so does Escape (Herdr does that).

import { h_flex, v_flex } from "gpui-base";
import { div } from "gpui-kit";
import { AGENT_SORTS, agentSortOf } from "../core/agents.js";
import { DEFAULT_SETTINGS } from "../core/settings.js";
import { SPACE_SORTS, spaceSortOf } from "../core/sorting.js";
import { readTab } from "../core/top-row.js";
import { AGENTS_SORT_KEY, ASK_KEY, SPACES_SORT_KEY, TAB_KEY } from "../flows/keys.js";
import { readSettings } from "../flows/settings-file.js";
import { icon, MENU_GAP, MENU_PADDING, menuRow, menuRule, ROW_HEIGHT, RULE_HEIGHT, TEXT } from "./ui.js";

/** @import { AsyncContext, Context, Element } from "gpui-kit" */
/** @import { Tab } from "../core/top-row.js" */
/** @import { Host, Theme } from "../flows/host-type.js" */

export const MENU_WIDTH = 230;
const HEADING_HEIGHT = 20;

/**
 * @param {Tab} tab
 * @returns {number} the menu's height: a heading, the orders, a line and "New project…"
 */
export function menuHeight(tab) {
  const rows = (tab === "agents" ? AGENT_SORTS.length : SPACE_SORTS.length) + 1;
  // The heading, the rows and the line are the list's children, with a gap between neighbours.
  return MENU_PADDING * 2 + HEADING_HEIGHT + rows * ROW_HEIGHT + RULE_HEIGHT + (rows + 1) * MENU_GAP;
}

/** @param {boolean} ticked */
const mark = (ticked) => (ticked ? icon("check", 12) : div().size(12).flex_none());

export class ListMenu {
  /** @param {Host} host */
  constructor(host) {
    this.host = host;
    const given = host.props();
    this.tab = readTab(given.tab);
    this.overlay = typeof given.overlay === "string" ? given.overlay : undefined;
    this.settings = DEFAULT_SETTINGS;
  }

  /** @param {AsyncContext} cx */
  init(cx) {
    if (this.host.checking()) return;
    // Where an order starts before anybody chose one is a setting.
    cx.spawn(async (inner) => {
      this.settings = await readSettings(this.host);
      inner.notify();
    });
  }

  close() {
    if (this.overlay !== undefined) this.host.closeOverlay(this.overlay);
  }

  /** @returns {{ key: string, current: string, orders: readonly { id: string, label: string }[] }} */
  choices() {
    const { host, settings } = this;
    return this.tab === "agents"
      ? {
          key: AGENTS_SORT_KEY,
          current: agentSortOf(host.shared(AGENTS_SORT_KEY), settings.agentsSort).id,
          orders: AGENT_SORTS,
        }
      : {
          key: SPACES_SORT_KEY,
          current: spaceSortOf(host.shared(SPACES_SORT_KEY), settings.spacesSort).id,
          orders: SPACE_SORTS,
        };
  }

  newProject() {
    this.host.setShared(TAB_KEY, "spaces");
    this.host.setShared(ASK_KEY, { what: "new-project", at: this.host.now() });
    this.close();
  }

  /**
   * @param {Context} _cx
   * @returns {Element}
   */
  render(_cx) {
    const t = this.host.theme();
    const { key, current, orders } = this.choices();
    return v_flex()
      .id("list-menu")
      .size_full()
      .p(MENU_PADDING)
      .gap(MENU_GAP)
      .bg(t.popover)
      .text_size(TEXT.body)
      .text_color(t.foreground)
      .child(
        h_flex()
          .h(HEADING_HEIGHT)
          .flex_none()
          .px(8)
          .items_center()
          .text_size(TEXT.caption)
          .text_color(t.dim)
          .child(this.tab === "agents" ? "Arrange agents" : "Arrange spaces"),
      )
      .children(
        orders.map((order) =>
          menuRow(`order-${order.id}`, order.label, mark(order.id === current), t, () => {
            this.host.setShared(key, order.id);
            this.close();
          }),
        ),
      )
      .child(menuRule(t))
      .child(menuRow("new-project", "New project…", mark(false), t, () => this.newProject()));
  }
}
