// The field a project's name is typed into, in the list itself: in place of its heading to rename it, and
// at the top of the list for a new one. Enter saves, Escape or the cross leaves everything as it was, and a
// name that cannot be used says why beneath. One field at a time. What a name may be is core/projects.js.

import { h_flex, Input, InputState, v_flex } from "gpui-base";
import { div } from "gpui-kit";
import { nameProblem } from "../core/projects.js";
import { icon, iconButton, ROW_HEIGHT, TEXT } from "./ui.js";

/** @import { Context, Element } from "gpui-kit" */
/** @import { Theme } from "../flows/host-type.js" */
/** @import { createSidebar } from "../flows/sidebar.js" */

/** How long after the field appears it takes the keyboard: a closing menu gives the keyboard back first. */
const FOCUS_MS = 150;

export class NameField {
  /**
   * Call from the view's `init`: a text field's state cannot be made while drawing.
   * @param {ReturnType<typeof createSidebar>} sidebar
   * @param {(project: string, space: string | null) => void} added told the id of a project this made, and the space
   *   the field was opened to move into it
   */
  constructor(sidebar, added) {
    this.sidebar = sidebar;
    this.added = added;
    this.input = InputState.new({ placeholder: "Project name" });
    /** @type {{ id: string | null, space: string | null } | null} the project whose name is typed, `id` null for a new one */
    this.editing = null;
    this.problem = "";
    this.input.on("submit", (_event, cx) => this.save(cx));
  }

  /**
   * @param {string | null} id the project to rename, null for a new one
   * @param {string} name what the field starts with
   * @param {Context} cx
   * @param {string | null} [space] the space to move into the new project
   */
  open(id, name, cx, space = null) {
    this.editing = { id, space };
    this.problem = "";
    // A new one is opened while the list is drawn, where the field's text is left alone until the timer.
    if (id !== null) this.input.set_value(name);
    cx.timer.after(FOCUS_MS, (later) => {
      // A rename that was open left its name in the field.
      if (id === null) this.input.set_value(name);
      this.input.focus();
      later.notify();
    });
  }

  /** @param {Context} cx */
  close(cx) {
    this.editing = null;
    this.problem = "";
    this.input.set_value("");
    this.input.blur();
    cx.notify();
  }

  /** @param {Context} cx */
  save(cx) {
    const { editing } = this;
    if (editing === null) return;
    const name = this.input.value();
    this.problem = nameProblem(this.sidebar.projects(), name, editing.id);
    if (this.problem !== "") {
      cx.notify();
      return;
    }
    if (editing.id !== null) this.sidebar.renameProject(editing.id, name);
    else if (this.sidebar.addProject(name)) {
      const made = this.sidebar.projects().projects.at(-1);
      if (made !== undefined) this.added(made.id, editing.space);
    }
    this.close(cx);
  }

  /**
   * @param {Theme} t
   * @returns {Element} the field, and under it what is wrong with the name
   */
  render(t) {
    return v_flex()
      .id("project-name")
      .child(
        h_flex()
          .id("project-name-row")
          .h(ROW_HEIGHT)
          .px(6)
          .gap(6)
          .items_center()
          .on_key_down((event, cx) => {
            if (event.key !== "escape") return;
            cx.stop_propagation();
            this.close(cx);
          })
          .child(icon("folder", 12).text_color(t.dim))
          .child(
            div()
              .flex_1()
              .min_w(0)
              .px(5)
              .rounded(5)
              .border(1)
              .border_color(t.accent)
              .bg(t.surface)
              .text_size(TEXT.label)
              .text_color(t.foreground)
              .child(Input.new(this.input)),
          )
          .child(
            iconButton({
              id: "project-name-leave",
              icon: "close",
              label: "Leave it (Esc)",
              theme: t,
              onClick: (cx) => this.close(cx),
            }),
          ),
      )
      .when(this.problem !== "", (el) =>
        el.child(
          div().id("project-name-problem").pl(24).text_size(TEXT.label).text_color(t.blocked).child(this.problem),
        ),
      );
  }
}
