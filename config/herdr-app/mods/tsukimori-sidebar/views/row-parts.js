// The parts of the sidebar's top row: the fold button and the three views of the list (core/view.js). The
// `top` view lays them on one row; the lists draw those it has no room for, or the views themselves in a
// layout without it. The chosen view is a shared value, so every copy agrees.

import { h_flex } from "gpui-base";
import { div } from "gpui-kit";
import { pixelSize } from "../core/layout-tree.js";
import { DEFAULT_SETTINGS } from "../core/settings.js";
import { DEFAULT_WIDTH, rowPlan, sidebarToggle } from "../core/top-row.js";
import { VIEWS } from "../core/view.js";
import { VIEW_KEY } from "../flows/keys.js";
import { currentView } from "../flows/view.js";
import { icon, iconButton, TEXT } from "./ui.js";

/** @import { Element } from "gpui-kit" */
/** @import { RowPlan, Words } from "../core/top-row.js" */
/** @import { Host, Theme } from "../flows/host-type.js" */

/** The layout node the fold button resizes, when the layout does not say. */
const SIDEBAR = "sidebar";

export class RowParts {
  /** @param {Host} host */
  constructor(host) {
    this.host = host;
    /** Where the list starts, until the settings file has been read. */
    this.settings = DEFAULT_SETTINGS;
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
   * @param {Words} words
   * @param {boolean} waits whether somebody needs the person, which puts a dot on "Waiting"
   * @returns {Element} the three views as buttons, taking the room that is left
   */
  views(t, words, waits) {
    const current = currentView(this.host, this.settings.view);
    return h_flex()
      .flex_1()
      .min_w(0)
      .gap(2)
      .children(
        VIEWS.map(({ id, word, glyph, says }) => {
          const chosen = current === id;
          return h_flex()
            .id(`view-${id}`)
            .px(6)
            .h(24)
            .gap(4)
            .flex_none()
            .items_center()
            .rounded(6)
            .cursor_pointer()
            .text_size(TEXT.label)
            .font_medium()
            .text_color(chosen ? t.foreground : t.dim)
            .when(chosen, (el) => el.bg(t.selected))
            .when(!chosen, (el) => el.hover((s) => s.bg(t.hover).text_color(t.foreground)))
            .tooltip(says)
            .accessibility_label(`${word}: ${says}`)
            .on_mouse_down("left", (_event, cx) => cx.stop_propagation())
            .on_click((_event, cx) => {
              this.host.setShared(VIEW_KEY, id);
              cx.notify();
            })
            .child(
              div()
                .relative()
                .flex_none()
                .child(icon(glyph, 13))
                .when(id === "waiting" && waits, (el) =>
                  el.child(div().id("view-waiting-dot").absolute().top(-2).right(-3).size(5).rounded(3).bg(t.blocked)),
                ),
            )
            .when(words === "words" || chosen, (el) => el.child(word));
        }),
      );
  }
}
