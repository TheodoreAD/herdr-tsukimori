// The parts of the sidebar's top row: the fold button, the Spaces and Agents tabs, the button that opens
// the menu, and the +. The `top` view lays them on one row; the lists draw those it has no room for, or the
// tabs themselves in a layout without it. The chosen tab is a shared value, so every copy agrees.

import { h_flex } from "gpui-base";
import { pixelSize } from "../core/layout-tree.js";
import { DEFAULT_WIDTH, menuAnchor, readTab, rowPlan, sidebarToggle } from "../core/top-row.js";
import { TAB_KEY } from "../flows/keys.js";
import { MOD_NAME } from "../flows/settings-file.js";
import { MENU_WIDTH, menuHeight } from "./list-menu.js";
import { badge, iconButton, TEXT } from "./ui.js";

/** @import { Context, Element } from "gpui-kit" */
/** @import { RowPlan, Tab } from "../core/top-row.js" */
/** @import { Host, Theme } from "../flows/host-type.js" */

/** The layout node the fold button resizes, when the layout does not say. */
const SIDEBAR = "sidebar";

export class RowParts {
  /** @param {Host} host */
  constructor(host) {
    this.host = host;
    /** @type {{ x: number, y: number, width: number, height: number } | undefined} */
    this.menuBounds = undefined;
  }

  /** @returns {Tab} the tab on show */
  tab() {
    return readTab(this.host.shared(TAB_KEY));
  }

  /** @returns {string} the id of the sidebar's node */
  sidebarId() {
    const target = this.host.props().target;
    return typeof target === "string" ? target : SIDEBAR;
  }

  /** @returns {number | undefined} the sidebar's width as the layout has it now */
  width() {
    return pixelSize(this.host.layout(), this.sidebarId());
  }

  /** @returns {RowPlan} */
  plan() {
    return rowPlan(this.width() ?? DEFAULT_WIDTH, this.host.window());
  }

  fold() {
    const { host } = this;
    const next = sidebarToggle({
      width: this.width(),
      saved: host.shared("sidebar.width"),
      platform: host.window()?.platform,
    });
    if (next.remember !== null) host.setShared("sidebar.width", next.remember);
    host.setShared("sidebar.collapsed", next.collapsed);
    host.run("layout.resize", { id: this.sidebarId(), px: next.px });
  }

  /**
   * @param {Theme} t
   * @param {boolean} rail
   * @returns {Element}
   */
  foldButton(t, rail) {
    return iconButton({
      id: "sidebar-fold",
      icon: "panel-left",
      label: rail ? "Expand the sidebar" : "Fold the sidebar",
      theme: t,
      onClick: () => this.fold(),
    });
  }

  /**
   * @param {Theme} t
   * @param {number} agents how many there are
   * @returns {Element} the two tabs, taking the room that is left
   */
  tabs(t, agents) {
    const current = this.tab();
    /**
     * @param {Tab} id
     * @param {string} label
     * @param {number | null} count
     */
    const tab = (id, label, count) =>
      h_flex()
        .id(`lists-tab-${id}`)
        .px(6)
        .h(24)
        .min_w(0)
        .gap(4)
        .items_center()
        .rounded(6)
        .cursor_pointer()
        .text_size(TEXT.label)
        .font_medium()
        .text_color(current === id ? t.foreground : t.dim)
        .when(current === id, (el) => el.bg(t.selected))
        .when(current !== id, (el) => el.hover((s) => s.bg(t.hover).text_color(t.foreground)))
        .on_mouse_down("left", (_event, cx) => cx.stop_propagation())
        .on_click((_event, cx) => {
          this.host.setShared(TAB_KEY, id);
          cx.notify();
        })
        .child(label)
        .when(count !== null, (el) => el.child(badge(count ?? 0, t)));
    return h_flex()
      .flex_1()
      .min_w(0)
      .gap(2)
      .child(tab("spaces", "Spaces", null))
      .child(tab("agents", "Agents", agents));
  }

  /**
   * The menu is a popup, another copy of this mod, under its button; centered when the button's place is
   * not known.
   */
  openMenu() {
    const { host } = this;
    const tab = this.tab();
    const zoom = host.zoom();
    const at = menuAnchor(this.menuBounds, MENU_WIDTH * zoom);
    host.openOverlay({
      mod: MOD_NAME,
      kind: at === undefined ? "dialog" : "popup",
      width: MENU_WIDTH,
      height: menuHeight(tab),
      ...(at === undefined ? {} : { at }),
      props: { view: "menu", tab },
    });
  }

  /**
   * @param {Theme} t
   * @returns {Element[]} the menu's button, and a new space
   */
  buttons(t) {
    return [
      iconButton({
        id: "list-options",
        icon: "sliders",
        label: "Order, and new project",
        theme: t,
        onClick: () => this.openMenu(),
      }).on_mouse_down("left", (event, cx) => {
        cx.stop_propagation();
        this.menuBounds = /** @type {{ x: number, y: number, width: number, height: number } | undefined} */ (
          /** @type {unknown} */ (event.bounds)
        );
      }),
      iconButton({
        id: "new-space",
        icon: "plus",
        label: "New space",
        theme: t,
        onClick: () => this.host.run("space.new"),
      }),
    ];
  }
}
