// The menu of a space's "Move to…" glyph: up and down within its project, and every project with a tick at
// the one it is in. It is a popup, another copy of this mod, handed what it offers as props; a choice is
// asked of the lists by a shared value (core/requests.js) and closes it. What it lists is core/moving.js.

import { v_flex } from "gpui-base";
import { div } from "gpui-kit";
import { moveEntries } from "../core/moving.js";
import { ASK_KEY, VIEW_KEY } from "../flows/keys.js";
import { icon, MENU_GAP, MENU_PADDING, menuRow, menuRule, ROW_HEIGHT, RULE_HEIGHT, TEXT } from "./ui.js";

/** @import { Context, Element } from "gpui-kit" */
/** @import { MoveEntry } from "../core/moving.js" */
/** @import { Request } from "../core/requests.js" */
/** @import { Host, Theme } from "../flows/host-type.js" */

export const MOVE_MENU_WIDTH = 200;
/** With more projects than fit this the menu scrolls, in px. */
const MAX_HEIGHT = 420;

/**
 * @param {readonly MoveEntry[]} entries
 * @returns {number} the menu's height
 */
export function moveMenuHeight(entries) {
  const rules = entries.filter((entry) => entry.kind === "rule").length;
  const rows = entries.length - rules;
  const height = MENU_PADDING * 2 + rows * ROW_HEIGHT + rules * RULE_HEIGHT + (entries.length - 1) * MENU_GAP;
  return Math.min(MAX_HEIGHT, height);
}

/**
 * @typedef {object} MoveProps what the lists open this popup with
 * @property {string} space
 * @property {boolean} up
 * @property {boolean} down
 * @property {{ id: string, name: string }[]} projects
 * @property {string} current
 * @property {string} shown the view on show
 */

export class MoveMenu {
  /** @param {Host} host */
  constructor(host) {
    this.host = host;
    const given = host.props();
    this.overlay = typeof given.overlay === "string" ? given.overlay : undefined;
    this.offer = /** @type {MoveProps} */ (/** @type {unknown} */ (given));
  }

  init() {}

  close() {
    if (this.overlay !== undefined) this.host.closeOverlay(this.overlay);
  }

  /** @param {Pick<Request, "what" | "project">} choice */
  ask(choice) {
    // The name field of a new project opens in the list in the user's own order.
    if (choice.what === "new-project" && this.offer.shown !== "spaces") this.host.setShared(VIEW_KEY, "spaces");
    this.host.setShared(ASK_KEY, { ...choice, space: this.offer.space, at: this.host.now() });
    this.close();
  }

  /**
   * @param {MoveEntry} entry
   * @param {Theme} t
   * @returns {Element}
   */
  entry(entry, t) {
    const blank = () => div().size(12).flex_none();
    if (entry.kind === "rule") return menuRule(t);
    if (entry.kind === "up")
      return menuRow("move-up", "Move up", icon("arrow-up", 12), t, () => this.ask({ what: "move-up" }));
    if (entry.kind === "down")
      return menuRow("move-down", "Move down", icon("arrow-down", 12), t, () => this.ask({ what: "move-down" }));
    if (entry.kind === "new")
      return menuRow("move-new-project", "New project…", blank(), t, () => this.ask({ what: "new-project" }));
    return menuRow(`move-to-${entry.id}`, entry.name, entry.ticked ? icon("check", 12) : blank(), t, () => {
      if (entry.ticked) this.close();
      else this.ask({ what: "to-project", project: entry.id });
    });
  }

  /**
   * @param {Context} _cx
   * @returns {Element}
   */
  render(_cx) {
    const t = this.host.theme();
    return v_flex()
      .id("move-menu")
      .size_full()
      .p(MENU_PADDING)
      .gap(MENU_GAP)
      .overflow_y_scroll()
      .bg(t.popover)
      .text_size(TEXT.body)
      .text_color(t.foreground)
      .children(moveEntries(this.offer).map((entry) => this.entry(entry, t)));
  }
}
