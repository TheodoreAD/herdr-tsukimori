// The bar: the + for a new tab, the "Go to" field and the command palette in the middle, then (to the right) the panel buttons,
// the ⋮, and the window's own buttons where the layout has to draw them. Every decision it makes is in
// core/ and flows/; this draws the result and turns the pointer's events into the calls those need.
//
// Dragging a button follows core/drag.js: a press only becomes a drag after it has lasted and moved, the
// button keeps its place while a copy follows the pointer, a line shows the gap it would land in, and
// nothing is changed until the release. A drop on the ⋮ hides the button, a drop in a gap places it, a
// release anywhere else is a cancel. A click that ends a drag is not a click (CLICK_GUARD_MS).

import { h_flex } from "gpui-base";
import { div } from "gpui-kit";
import { parseButtons, withLabels } from "../core/buttons.js";
import { aim, CLICK_GUARD_MS, dropOf, moveDrag, pressButton, previewLeft, previewWidth, slotAt } from "../core/drag.js";
import { isPanelShown } from "../core/layout-tree.js";
import { menuAnchor, menuHeight } from "../core/overflow.js";
import { parseRememberPanels } from "../core/panel-memory.js";
import { COMMANDS_ACTION, COMMANDS_LABEL, commandsWidth, SEARCH_LABEL, searchText } from "../core/search.js";
import { DEFAULT_SETTINGS } from "../core/settings.js";
import { runButton, runCommand } from "../flows/actions.js";
import { hideButton, placeButton } from "../flows/arrange.js";
import { FILES_EVERY_MS, lookForFiles, readTitles } from "../flows/button-facts.js";
import { createCommandHandler } from "../flows/commands.js";
import { createPanelMemory } from "../flows/panel-sync.js";
import { MOD_NAME, readSettings } from "../flows/settings-file.js";
import { toolbarModel } from "../flows/toolbar-model.js";
import { DESK_KEY, deskTotal } from "../shared/desk-count.js";
import { SIZE } from "../shared/type-scale.js";
import { BUTTON_HEIGHT, boundsOf, dropLine, GAP, icon, squareButton, TEXT, windowButton } from "./ui.js";

/** @import { Context, AsyncContext, Element } from "gpui-kit" */
/** @import { Button } from "../core/buttons.js" */
/** @import { Drag, Bounds } from "../core/drag.js" */
/** @import { Host } from "../flows/host-type.js" */

/** How often the panel memory looks at the layout, in ms. */
const MEMORY_EVERY_MS = 300;
/** The bar's width until the first size report arrives, in px. */
const FIRST_WIDTH = 1200;
/** The popup the + opens: Herdr's own menu of what a new tab can be. */
const NEW_TAB_MENU = { mod: "new-menu", kind: /** @type {const} */ ("popup"), width: 250, height: 512 };
/** The room the Crowley button takes, with its gap, without and with a number, in px. */
const CROWLEY_WIDTH = 88;
const CROWLEY_COUNT_WIDTH = 30;

export class ToolbarView {
  /** @param {Host} host */
  constructor(host) {
    this.host = host;
    const parsed = parseButtons(host.props().buttons);
    /** @type {Button[]} */
    this.buttons = parsed.buttons;
    this.problems = parsed.problems;
    /** @type {Record<string, string>} */
    this.titles = {}; // the names of the buttons the layout gives none, from their panels' mods
    /** @type {Set<string>} */
    this.files = new Set(); // the files a button's `when` names that are there
    this.settings = DEFAULT_SETTINGS;
    this.width = FIRST_WIDTH; // the bar's width in the px a mod writes, until it reports its size
    /** @type {Drag | undefined} */
    this.drag = undefined;
    /** @type {string[]} */
    this.visibleIds = []; // what the last render drew, which is what a drop is measured against
    /** @type {string[]} */
    this.dragFrom = []; // the same, when the press began
    this.ignoreClickUntil = 0;
    /** @type {Bounds | undefined} */
    this.barBounds = undefined;
    /** @type {Bounds | undefined} */
    this.moreBounds = undefined;
  }

  /** @param {AsyncContext} cx */
  init(cx) {
    const { host } = this;
    for (const problem of this.problems) host.warn(problem);
    if (host.checking()) return; // a check runs init for real, and what follows starts timers and reads files

    cx.spawn(async (cx) => {
      this.settings = await readSettings(host);
      cx.notify();
    });
    cx.spawn(async (cx) => {
      this.titles = await readTitles(host, this.buttons);
      this.buttons = withLabels(this.buttons, this.titles);
      cx.notify();
      await this.lookForFiles(cx);
    });
    const memory = parseRememberPanels(host.props().rememberPanels);
    if (memory.problem !== undefined) host.warn(memory.problem);
    if (memory.target !== undefined) {
      const panels = createPanelMemory(host, memory.target);
      panels.tick();
      cx.timer.every(MEMORY_EVERY_MS, () => panels.tick());
    }
    const handle = createCommandHandler({
      host,
      buttons: () => this.buttons,
      files: () => this.files,
      openMenu: () => this.openMenu(),
    });
    cx.spawn(async () => {
      for (;;) {
        const command = await host.nextCommand();
        try {
          handle(command);
        } catch (error) {
          // One command that fails must not end the loop: it is the keyboard's only way in.
          host.notify({
            title: "Toolbar",
            body: error instanceof Error ? error.message : String(error),
            level: "error",
          });
        }
      }
    });
  }

  /**
   * Shows the buttons whose file is there, and looks again later for those whose file is not.
   * @param {AsyncContext} cx
   */
  async lookForFiles(cx) {
    const { changed, missing } = await lookForFiles(this.host, this.buttons, this.files);
    if (changed) cx.notify();
    if (missing) cx.timer.after(FILES_EVERY_MS, (cx) => void cx.spawn((cx) => this.lookForFiles(cx)));
  }

  /** @returns {import("../flows/toolbar-model.js").ToolbarModel} what fits beside the Crowley button */
  model() {
    const desk = deskTotal(this.host.shared(DESK_KEY));
    const taken = desk === null ? 0 : CROWLEY_WIDTH + (desk > 0 ? CROWLEY_COUNT_WIDTH : 0);
    return toolbarModel(this.host, this.buttons, this.files, this.width - taken);
  }

  // ---- the ⋮ menu

  /** Opens the ⋮ menu: a popup that is another copy of this mod, handed what it needs as props. */
  openMenu() {
    const { host } = this;
    const zoom = host.zoom();
    const model = this.model();
    const at = menuAnchor(this.moreBounds, this.barBounds, this.settings.menuWidth * zoom);
    // A bar's place is only measured when the pointer crosses it, so a menu opened first from the keyboard
    // has no anchor, and a popup with none opens at the pointer, which can be anywhere. Centered, it is at
    // least where the eye is.
    host.openOverlay({
      mod: MOD_NAME,
      kind: at === undefined ? "dialog" : "popup",
      width: this.settings.menuWidth,
      height: menuHeight(model.overflow.length),
      ...(at === undefined ? {} : { at }),
      props: {
        menu: true,
        width: this.settings.menuWidth,
        buttons: host.props().buttons,
        labels: this.titles,
        overflow: model.overflow.map((button) => button.id),
      },
    });
  }

  // ---- dragging a button

  /**
   * @param {Button} button
   * @param {import("gpui-kit").MouseButtonEvent} event
   * @param {Context} cx
   */
  press(button, event, cx) {
    cx.stop_propagation();
    this.dragFrom = this.visibleIds;
    this.drag = pressButton(button, event.position, this.host.now());
  }

  /**
   * The pointer moved while a button is pressed.
   * @param {import("gpui-kit").Point} point
   * @param {import("../core/drag.js").Target | undefined | null} target `undefined` leaves the aim as it
   *   is, `null` aims at nothing
   * @param {Context} cx
   */
  follow(point, target, cx) {
    if (this.drag === undefined) return;
    this.drag = moveDrag(this.drag, point, this.host.now(), this.settings.dragDelayMs);
    if (target !== undefined) this.drag = aim(this.drag, target === null ? undefined : target);
    if (this.drag.active) cx.notify();
  }

  /**
   * The pointer is over the button at `index` of the bar.
   * @param {number} index
   * @param {import("gpui-kit").MouseMoveEvent} event
   * @param {Context} cx
   */
  overButton(index, event, cx) {
    const bounds = boundsOf(event.bounds);
    const slot = bounds ? slotAt(index, bounds, event.position.x) : index;
    this.follow(event.position, { kind: "slot", slot }, cx);
  }

  /**
   * A release over a button or the ⋮: carries out the drop.
   * @param {Context} cx
   */
  release(cx) {
    const drag = this.drag;
    this.drag = undefined;
    if (drag === undefined) return;
    const drop = dropOf(drag);
    if (drop.kind === "click") return; // the click that follows does the button's work
    this.ignoreClickUntil = this.host.now() + CLICK_GUARD_MS;
    if (drop.kind === "hide") hideButton(this.host, drag.id);
    else if (drop.kind === "place") placeButton(this.host, this.buttons, drag.id, this.dragFrom, drop.slot);
    cx.notify();
  }

  /**
   * The pointer left the bar, or was pressed outside it: nothing is dropped.
   * @param {Context} cx
   */
  cancel(cx) {
    if (this.drag === undefined) return;
    if (this.drag.active) this.ignoreClickUntil = this.host.now() + CLICK_GUARD_MS;
    this.drag = undefined;
    cx.notify();
  }

  /** @returns {boolean} whether a click now is the tail of a drag */
  clickIsStale() {
    return this.host.now() < this.ignoreClickUntil;
  }

  // ---- drawing

  /**
   * @param {Context} _cx
   * @returns {Element}
   */
  render(_cx) {
    const { host } = this;
    const t = host.theme();
    const zoom = host.zoom();
    const model = this.model();
    const desk = deskTotal(host.shared(DESK_KEY));
    this.visibleIds = model.visible.map((button) => button.id);
    const drag = this.drag?.active ? this.drag : undefined;
    const root = h_flex()
      .id("tsukimori-toolbar")
      .relative()
      .size_full()
      .min_w(0)
      .text_size(TEXT.button)
      .pl(model.inset)
      .pr(model.controls.length === 0 ? 10 : 0)
      .gap(GAP)
      .items_center()
      .bg(t.chrome)
      .border_b(1)
      .border_color(t.border)
      .on_size_change((size, cx) => {
        const width = size.width / zoom;
        if (Math.abs(width - this.width) < 1) return;
        this.width = width;
        cx.notify();
      })
      .on_mouse_move((event, cx) => {
        this.barBounds = boundsOf(event.bounds);
        this.follow(event.position, undefined, cx);
      })
      .on_mouse_up("left", (_event, cx) => this.cancel(cx))
      .on_mouse_down_out((_event, cx) => this.cancel(cx))
      .on_hover((hovered, cx) => {
        if (!hovered) this.cancel(cx);
      })
      .child(
        squareButton({
          id: "new-tab",
          content: icon("plus", 14),
          label: "New tab",
          theme: t,
          onClick: () => {
            if (!this.clickIsStale()) host.openOverlay(NEW_TAB_MENU);
          },
        }),
      )
      .child(div().flex_1().min_w(0))
      .when(model.search.kind !== "none", (el) => el.child(this.search(model, t)))
      .when(model.search.kind === "field" && model.search.commands, (el) => el.child(this.commands(model, t)))
      .when(model.search.kind !== "none", (el) => el.child(div().flex_1().min_w(0)))
      .when(desk !== null, (el) => el.child(this.crowley(desk ?? 0, t)))
      .child(this.toolbar(model, t, drag))
      .when(model.controls.length > 0, (el) =>
        el.child(
          h_flex()
            .id("corner")
            .h_full()
            .flex_none()
            .children(
              model.controls.map((control) =>
                windowButton({
                  id: `window-${control.id}`,
                  content: icon(control.icon, 16),
                  label: control.label,
                  theme: t,
                  closes: control.id === "close",
                  onClick: () => runCommand(host, control.label, control.command),
                }),
              ),
            ),
        ),
      );
    if (drag) root.child(this.preview(drag, t, zoom));
    return root;
  }

  /**
   * The field in the middle, or where there is no room for it, its icon. It opens the picker.
   * @param {import("../flows/toolbar-model.js").ToolbarModel} model
   * @param {import("../flows/host-type.js").Theme} t
   * @returns {Element}
   */
  search(model, t) {
    const label = model.shortcut === null ? SEARCH_LABEL : `${SEARCH_LABEL} (${model.shortcut})`;
    const open = () => {
      if (!this.clickIsStale()) runCommand(this.host, "Go to", "mod.open", { name: "picker" });
    };
    if (model.search.kind !== "field") {
      return squareButton({ id: "search", content: icon("search", 14), label, theme: t, onClick: open });
    }
    return h_flex()
      .id("search")
      .w(model.search.width)
      .h(BUTTON_HEIGHT)
      .min_w(0)
      .px(9)
      .gap(8)
      .items_center()
      .rounded(7)
      .bg(t.hover)
      .text_color(t.dim)
      .cursor_pointer()
      .accessibility_label(label)
      .hover((s) => s.bg(t.selected).text_color(t.foreground))
      .on_mouse_down("left", (_event, cx) => cx.stop_propagation())
      .on_click((_event, cx) => {
        cx.stop_propagation();
        open();
      })
      .child(icon("search", 13))
      .child(div().flex_1().min_w(0).truncate().child(searchText(model.search.width)))
      .when(model.shortcut !== null, (el) =>
        el.child(
          div()
            .id("search-shortcut")
            .flex_none()
            .text_size(SIZE.small)
            .child(model.shortcut ?? ""),
        ),
      );
  }

  /**
   * The button beside the field, which opens Herdr's command palette.
   * @param {import("../flows/toolbar-model.js").ToolbarModel} model
   * @param {import("../flows/host-type.js").Theme} t
   * @returns {Element}
   */
  commands({ commandsShortcut }, t) {
    return h_flex()
      .id("commands")
      .w(commandsWidth(commandsShortcut))
      .h(BUTTON_HEIGHT)
      .flex_none()
      .px(9)
      .items_center()
      .justify_between()
      .rounded(7)
      .bg(t.hover)
      .text_size(SIZE.small)
      .text_color(t.dim)
      .cursor_pointer()
      .tooltip("Run a command")
      .hover((s) => s.bg(t.selected).text_color(t.foreground))
      .on_mouse_down("left", (_event, cx) => cx.stop_propagation())
      .on_click((_event, cx) => {
        cx.stop_propagation();
        if (!this.clickIsStale()) runCommand(this.host, COMMANDS_LABEL, COMMANDS_ACTION);
      })
      .child(COMMANDS_LABEL)
      .when(commandsShortcut !== null, (el) =>
        el.child(
          div()
            .id("commands-shortcut")
            .child(commandsShortcut ?? ""),
        ),
      );
  }

  /**
   * The way to the decision page, with how many questions wait there.
   * @param {number} waiting
   * @param {import("../flows/host-type.js").Theme} t
   * @returns {Element}
   */
  crowley(waiting, t) {
    const label = waiting === 0 ? "Crowley: nothing waits" : `Crowley: ${waiting} to decide`;
    return h_flex()
      .id("crowley")
      .h(BUTTON_HEIGHT)
      .flex_none()
      .px(9)
      .gap(6)
      .items_center()
      .rounded(7)
      .border(1)
      .border_color(waiting > 0 ? t.blocked : t.border)
      .text_color(waiting > 0 ? t.foreground : t.muted)
      .cursor_pointer()
      .tooltip(label)
      .accessibility_label(label)
      .hover((s) => s.bg(t.hover))
      .on_mouse_down("left", (_event, cx) => cx.stop_propagation())
      .on_click((_event, cx) => {
        cx.stop_propagation();
        if (!this.clickIsStale()) runCommand(this.host, "Crowley", "tsukimori-clearing.decide");
      })
      .child("✉ Crowley")
      .when(waiting > 0, (el) =>
        el.child(
          div().px(6).rounded(8).bg(t.blocked).text_color(t.chrome).text_size(SIZE.small).child(String(waiting)),
        ),
      );
  }

  /**
   * @param {import("../flows/toolbar-model.js").ToolbarModel} model
   * @param {import("../flows/host-type.js").Theme} t
   * @param {Drag | undefined} drag
   * @returns {Element}
   */
  toolbar(model, t, drag) {
    const { host } = this;
    const bar = h_flex()
      .id("toolbar-buttons")
      .h(BUTTON_HEIGHT + 3)
      .gap(GAP)
      .items_center()
      .flex_none()
      .on_hover((hovered, cx) => {
        if (!hovered && this.drag?.active) this.follow(this.drag.point, null, cx);
      });
    const layout = host.layout();
    const count = model.visible.length;
    let group = model.visible[0]?.group;
    model.visible.forEach((button, index) => {
      if (button.group !== group) bar.child(div().w(1).h(16).mx(4).bg(t.border));
      group = button.group;
      const active = button.action.type === "panel" && isPanelShown(button.action, layout);
      const slot = drag?.target?.kind === "slot" ? drag.target.slot : undefined;
      bar.child(
        h_flex()
          .id(`button-${button.id}`)
          .relative()
          .h(BUTTON_HEIGHT)
          .px(8)
          .gap(5)
          .flex_none()
          .items_center()
          .rounded(6)
          .text_size(TEXT.button)
          .bg(active ? t.selected : t.chrome)
          .text_color(active ? t.foreground : t.muted)
          .tooltip(button.tooltip ?? button.label)
          .accessibility_label(button.label)
          .cursor_pointer()
          .hover((s) => s.bg(t.hover))
          .when(drag?.id === button.id, (el) => el.opacity(0.35))
          .when(button.icon !== undefined, (el) => el.child(icon(button.icon ?? "file")))
          .child(div().child(button.label))
          .when(slot === index, (el) => el.child(dropLine(t, "before")))
          .when(slot === count && index === count - 1, (el) => el.child(dropLine(t, "after")))
          .on_mouse_down("left", (event, cx) => this.press(button, event, cx))
          .on_mouse_move((event, cx) => this.overButton(index, event, cx))
          .on_mouse_up("left", (_event, cx) => {
            cx.stop_propagation();
            this.release(cx);
          })
          .on_click((_event, cx) => {
            cx.stop_propagation();
            this.release(cx); // a click can arrive without the release above, and a drag left open sticks
            if (!this.clickIsStale()) runButton(host, button);
          }),
      );
    });
    return bar.child(this.moreButton(model, t, drag));
  }

  /**
   * The ⋮: lists what has gone off the bar, and takes a dragged button to hide it.
   * @param {import("../flows/toolbar-model.js").ToolbarModel} model
   * @param {import("../flows/host-type.js").Theme} t
   * @param {Drag | undefined} drag
   * @returns {Element}
   */
  moreButton(model, t, drag) {
    const over = drag?.target?.kind === "overflow";
    const tooltip =
      model.overflow.length === 0
        ? "More: drop a button here to hide it"
        : `More: ${model.overflow.length} not on the bar · drop a button here to hide it`;
    return squareButton({
      id: "toolbar-more",
      content: icon("more", 16),
      label: tooltip,
      theme: t,
      onClick: () => {
        if (!this.clickIsStale()) this.openMenu();
      },
    })
      .when(over, (el) => el.bg(t.selected).border(1).border_color(t.accent))
      .on_mouse_down("left", (event, cx) => {
        cx.stop_propagation();
        this.moreBounds = boundsOf(event.bounds) ?? this.moreBounds;
      })
      .on_mouse_move((event, cx) => {
        this.moreBounds = boundsOf(event.bounds);
        this.follow(event.position, { kind: "overflow" }, cx);
      })
      .on_mouse_up("left", (_event, cx) => {
        cx.stop_propagation();
        this.release(cx);
      });
  }

  /**
   * The copy of the dragged button that follows the pointer.
   * @param {Drag} drag
   * @param {import("../flows/host-type.js").Theme} t
   * @param {number} zoom
   * @returns {Element}
   */
  preview(drag, t, zoom) {
    const width = previewWidth(drag.label, drag.icon !== undefined);
    const bar = this.barBounds;
    const left = previewLeft(
      drag.point.x / zoom,
      (bar?.x ?? 0) / zoom,
      (bar?.width ?? this.width * zoom) / zoom,
      width,
    );
    return h_flex()
      .id("drag-preview")
      .absolute()
      .left(left)
      .top(6)
      .h(BUTTON_HEIGHT + 3)
      .w(width)
      .px(9)
      .gap(5)
      .items_center()
      .rounded(7)
      .border(1)
      .border_color(t.accent)
      .bg(t.raised)
      .text_color(t.foreground)
      .opacity(0.95)
      .when(drag.icon !== undefined, (el) => el.child(icon(drag.icon ?? "file")))
      .child(div().min_w(0).truncate().child(drag.label));
  }
}
