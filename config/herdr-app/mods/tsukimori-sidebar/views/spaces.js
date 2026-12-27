// The spaces list: this computer's spaces, each with its branch, how far it is from its upstream and its
// PR; worktrees under their main space; projects and other machines as headings. Everything it decides
// is in core/ and flows/; this draws the model and turns the pointer's events into the calls those need.
//
// Projects are managed on their headings: under the pointer a heading offers a pencil, which turns it into
// a name field (views/name-field.js), and a bin, which asks in place and removes at a second click. Main
// has neither. A new project's field opens at the top of the list when a space's menu asks for one.
//
// Under the pointer a space of this computer offers a +, which shows the space and opens Herdr's own menu
// of what can be started there, as the toolbar's + does.
//
// A main space of this computer moves by a drag (views/space-drag.js): a line across the list shows where it
// lands, a marked heading which project it joins. Under the pointer its row also has a glyph that opens a
// menu to move it without dragging (views/move-menu.js), which asks by a shared value, for a new project too.

import { h_flex, ScrollHandle, v_flex } from "gpui-base";
import { div } from "gpui-kit";
import { moveEntries, moveOffer } from "../core/moving.js";
import { TONE_COLOURS } from "../core/pr-status.js";
import { DEFAULT_PROJECT, listProjects } from "../core/projects.js";
import { readRequest } from "../core/requests.js";
import { FIRST_LOOK, stepReveal } from "../core/reveal.js";
import { menuAnchor } from "../core/top-row.js";
import { groupOrder, groupRows } from "../core/worktrees.js";
import { ASK_KEY } from "../flows/keys.js";
import { MOD_NAME } from "../flows/settings-file.js";
import { DESK_KEY, repoCount } from "../shared/desk-count.js";
import { MOVE_MENU_WIDTH, moveMenuHeight } from "./move-menu.js";
import { NameField } from "./name-field.js";
import { insideCount } from "./questions.js";
import { LIST_GAP, SpaceDrag } from "./space-drag.js";
import { badge, dropLine, groupLabel, icon, iconButton, nameChip, nested, ROW_HEIGHT, TEXT } from "./ui.js";

/** @import { Context, Element } from "gpui-kit" */
/** @import { DropPlan } from "../core/moving.js" */
/** @import { PrBadge } from "../core/pr-entry.js" */
/** @import { MachineHeader } from "../core/machines.js" */
/** @import { Request } from "../core/requests.js" */
/** @import { Host, Runner, Theme } from "../flows/host-type.js" */
/** @import { SidebarModel, SpaceRow } from "../flows/sidebar.js" */
/** @import { createSidebar } from "../flows/sidebar.js" */

/**
 * @typedef {object} DrawContext what a draw needs besides the model
 * @property {Theme} t
 * @property {(row: SpaceRow) => Element[]} under the rows beneath a space (its tabs and agents), none in a list of spaces alone
 * @property {Element[]} above rows drawn above every space (the pinned agents)
 * @property {(rows: readonly SpaceRow[]) => number} inside how many questions a fold over these spaces hides
 * @property {Context} cx the draw's own context
 */

/** Herdr's own menu of what a new tab can be, which starts it in the space on show. */
const NEW_MENU = { mod: "new-menu", kind: /** @type {const} */ ("popup"), width: 250, height: 512 };
/** How long the copy button shows that it copied. */
const COPIED_MS = 1500;
/** How long a bin waits for its second click. */
export const CONFIRM_MS = 3000;

export class SpacesPanel {
  /**
   * @param {Host} host
   * @param {ReturnType<typeof createSidebar>} sidebar
   * @param {Runner} runner
   */
  constructor(host, sidebar, runner) {
    this.host = host;
    this.sidebar = sidebar;
    this.runner = runner;
    this.scroll = ScrollHandle.new();
    this.reveal = FIRST_LOOK;
    this.clickedAt = -Infinity;
    this.drag = new SpaceDrag(host, sidebar, (space, plan, model) => this.drop(space, plan, model));
    /** @type {string | null} the space whose row the pointer is on, which offers its glyphs */
    this.hoveredSpace = null;
    /** @type {{ x: number, y: number, width: number, height: number } | undefined} the move glyph's, when pressed */
    this.moveBounds = undefined;
    /** @type {{ x: number, y: number, width: number, height: number } | undefined} the +'s, when pressed */
    this.newBounds = undefined;
    /** Whether the PR notice's command was copied a moment ago. */
    this.copied = false;
    /** @type {string | null} the project whose heading the pointer is on, which offers its tools */
    this.hoveredProject = null;
    /** @type {{ id: string, at: number } | null} the project whose bin was clicked once, and when */
    this.removing = null;
    /** @type {number | null} when the last request of a popup that was seen was made */
    this.asked = null;
    /** @type {{ project: string } | "field" | null} what the next draw scrolls to */
    this.jumpTo = null;
    this.name = new NameField(sidebar, (project, space) => {
      this.jumpTo = { project };
      if (space !== null) this.join(space, project);
    });
  }

  // ---- what a popup asks

  /**
   * A popup is another copy of the mod, so it asks by a shared value. A move is carried out after the draw,
   * and taken off the shared value, so that a second copy of the list does not make it again.
   * @param {Context} cx
   */
  noticeRequest(cx) {
    const request = readRequest(this.host.shared(ASK_KEY), this.host.now());
    if (request === null || request.at === this.asked) return;
    this.asked = request.at;
    if (request.what === "new-project") {
      this.jumpTo = "field";
      this.name.open(null, "", cx, request.space);
      return;
    }
    cx.timer.after(0, (later) => {
      if (readRequest(this.host.shared(ASK_KEY), this.host.now())?.at !== request.at) return;
      this.host.setShared(ASK_KEY, null);
      this.carryOut(request);
      later.notify();
    });
  }

  // ---- moving a space

  /** @param {Request} request one that moves a space */
  carryOut({ what, space, project }) {
    const { model } = this.drag;
    if (model === undefined) return;
    if (project !== undefined) {
      this.join(space, project);
      return;
    }
    const rows = model.machines.find((group) => group.machine === null)?.rows ?? [];
    const offer = moveOffer(rows, model.projects?.projectOfRow ?? {}, model.spacesSort, space);
    const onto = what === "move-up" ? offer.up : offer.down;
    if (onto !== null) this.reorder(model, groupOrder(rows, space, onto, what === "move-up" ? "before" : "after"));
  }

  /**
   * @param {string} space a space's id; one that has closed is left alone
   * @param {string} project
   */
  join(space, project) {
    const moved = this.host.spaces().find((one) => one.id === space);
    if (moved !== undefined) this.sidebar.moveToProject(moved, project);
  }

  /**
   * @param {SidebarModel} model
   * @param {readonly string[]} order this computer's ids in their new order
   */
  reorder(model, order) {
    const others = model.machines.filter((group) => group.machine !== null).flatMap((group) => group.rows);
    this.sidebar.followOrder([...order, ...others.map((one) => one.space.id)]);
  }

  /**
   * What a release does.
   * @param {string} space
   * @param {DropPlan} plan
   * @param {SidebarModel} model
   */
  drop(space, plan, model) {
    if (plan.order !== null) this.reorder(model, plan.order);
    if (plan.project !== null) this.join(space, plan.project);
  }

  /**
   * The menu is a popup, another copy of this mod, under the glyph; centered when the glyph's place is not
   * known.
   * @param {string} space
   * @param {SidebarModel} model
   */
  openMoveMenu(space, model) {
    const rows = model.machines.find((group) => group.machine === null)?.rows ?? [];
    const offer = moveOffer(rows, model.projects?.projectOfRow ?? {}, model.spacesSort, space);
    const props = {
      view: "move",
      space,
      up: offer.up !== null,
      down: offer.down !== null,
      projects: listProjects(model.projectState).map(({ id, name }) => ({ id, name })),
      current: offer.current,
      shown: model.view,
    };
    const at = menuAnchor(this.moveBounds, MOVE_MENU_WIDTH * this.host.zoom());
    this.host.openOverlay({
      mod: MOD_NAME,
      kind: at === undefined ? "dialog" : "popup",
      width: MOVE_MENU_WIDTH,
      height: moveMenuHeight(moveEntries(props)),
      ...(at === undefined ? {} : { at }),
      props,
    });
  }

  // ---- starting something in a space

  /**
   * Shows the space and opens the menu under the +, or at the pointer, which is on it, when its place is not
   * known.
   * @param {string} space
   */
  openNewMenu(space) {
    // The space may change on show; that was asked for here, so the list stays where it is.
    this.clickedAt = this.host.now();
    this.sidebar.select(space);
    const at = menuAnchor(this.newBounds, NEW_MENU.width * this.host.zoom());
    this.host.openOverlay({ ...NEW_MENU, ...(at === undefined ? {} : { at }) });
  }

  // ---- managing projects

  /**
   * @param {string} project
   * @returns {boolean} whether its bin is waiting for the second click
   */
  confirming(project) {
    return this.removing?.id === project && this.host.now() - this.removing.at < CONFIRM_MS;
  }

  /**
   * A click on a heading's bin: the first asks, a second one in time removes.
   * @param {string} project
   * @param {Context} cx
   */
  bin(project, cx) {
    if (this.confirming(project)) {
      this.removing = null;
      this.sidebar.removeProject(project);
    } else {
      const asked = { id: project, at: this.host.now() };
      this.removing = asked;
      cx.timer.after(CONFIRM_MS, (later) => {
        if (this.removing !== asked) return;
        this.removing = null;
        later.notify();
      });
    }
    cx.notify();
  }

  // ---- drawing

  /**
   * @param {PrBadge} pr
   * @param {Theme} t
   * @returns {Element}
   */
  prBadge(pr, t) {
    const colour = t[TONE_COLOURS[pr.first.state.tone]] ?? t.dim;
    return h_flex()
      .id("pr")
      .gap(3)
      .items_center()
      .flex_none()
      .text_size(TEXT.caption)
      .child(icon(pr.first.state.icon, 12).text_color(colour).tooltip(pr.first.tooltip))
      .child(
        div()
          .id("pr-number")
          .text_color(colour)
          .tooltip(pr.first.linkTooltip)
          .on_click((event, cx) => {
            if (!event.modifiers.platform && !event.modifiers.control) return;
            cx.stop_propagation();
            cx.open_url(pr.first.url);
          })
          .child(pr.first.number),
      )
      .when(pr.more !== null, (el) =>
        el.child(
          div()
            .text_color(t.dim)
            .tooltip(pr.more?.tooltip ?? "")
            .child(pr.more?.text ?? ""),
        ),
      );
  }

  /**
   * @param {SpaceRow} row
   * @param {SidebarModel} model
   * @param {Theme} t
   * @returns {Element}
   */
  spaceRow(row, model, t) {
    const { id } = row.space;
    const offering = row.space.machine === null && this.hoveredSpace === id && this.drag.dragged() === null;
    const movable = offering && row.tree === null;
    const waiting = row.space.machine === null ? repoCount(this.host.shared(DESK_KEY), row.space.folder) : 0;
    // No spirit on a space: the spirits are the sessions', on the tabs and agents beneath it.
    const lit = row.space.active && !model.quiet(row.space);
    const line = h_flex()
      .id(`space-${row.space.id}`)
      .h(ROW_HEIGHT)
      .px(6)
      .gap(6)
      .items_center()
      .rounded(6)
      .cursor_pointer()
      .text_size(TEXT.body)
      .text_color(lit ? t.foreground : t.muted)
      .when(lit, (el) => el.bg(t.selected))
      .when(!lit, (el) => el.hover((s) => s.bg(t.hover)))
      .on_hover((over, cx) => {
        if (!over && this.hoveredSpace !== id) return;
        this.hoveredSpace = over ? id : null;
        cx.notify();
      })
      .on_mouse_down("left", (event, cx) => {
        this.clickedAt = this.host.now();
        this.drag.press(row, event, cx);
      })
      .on_click((_event, cx) => {
        // A drag that comes back to the row it began on ends in a click, which is not one.
        if (this.drag.moved) return;
        this.drag.end();
        this.sidebar.select(row.space.id);
        cx.notify();
      })
      .child(nameChip(row.name, row.wash, row.space.active ? t.foreground : t.muted))
      .when(waiting > 0, (el) =>
        el.child(
          div()
            .id(`desk-${id}`)
            .flex_none()
            .px(6)
            .rounded(8)
            .bg(t.blocked)
            .text_color(t.background)
            .text_size(TEXT.caption)
            .cursor_pointer()
            .tooltip(`Crowley: ${waiting} to decide in this repo`)
            .on_mouse_down("left", (_event, cx) => cx.stop_propagation())
            .on_click((_event, cx) => {
              cx.stop_propagation();
              this.host.run("tsukimori-clearing.decide");
            })
            .child(`✉ ${waiting}`),
        ),
      )
      .child(
        div()
          .flex_1()
          .min_w(0)
          .truncate()
          .text_size(TEXT.label)
          .text_color(t.dim)
          .when(row.branch !== null, (el) => el.tooltip(row.branch ?? ""))
          .child(row.branch ?? ""),
      )
      .when(row.ahead > 0 || row.behind > 0, (el) =>
        el.child(
          div()
            .flex_none()
            .text_size(TEXT.caption)
            .text_color(t.dim)
            .tooltip(`${row.ahead} ahead of its upstream, ${row.behind} behind`)
            .child(`${row.ahead > 0 ? `↑${row.ahead}` : ""}${row.behind > 0 ? ` ↓${row.behind}` : ""}`.trim()),
        ),
      )
      .when(row.pr !== null, (el) => el.child(row.pr === null ? div() : this.prBadge(row.pr, t)))
      .when(offering, (el) =>
        el.child(
          iconButton({
            id: `new-here-${id}`,
            icon: "plus",
            label: "New session here",
            theme: t,
            size: 13,
            onClick: () => this.openNewMenu(id),
          }).on_mouse_down("left", (event, cx) => {
            cx.stop_propagation();
            this.newBounds = /** @type {typeof this.newBounds} */ (/** @type {unknown} */ (event.bounds));
          }),
        ),
      )
      .when(movable, (el) =>
        el.child(
          iconButton({
            id: `move-${id}`,
            icon: "move",
            label: "Move to…",
            theme: t,
            size: 13,
            onClick: () => this.openMoveMenu(id, model),
          }).on_mouse_down("left", (event, cx) => {
            cx.stop_propagation();
            this.moveBounds = /** @type {typeof this.moveBounds} */ (/** @type {unknown} */ (event.bounds));
          }),
        ),
      );
    const tree = row.tree === null ? null : row.tree.startsWith("└") ? "└" : "├";
    return tree === null ? line : nested([tree], line, t);
  }

  /**
   * @param {MachineHeader} header
   * @param {Theme} t
   * @param {number} questions those its fold hides
   * @returns {Element}
   */
  machineHeader(header, t, questions) {
    const name = header.machine ?? "";
    return h_flex()
      .id(`machine-${name}`)
      .h(ROW_HEIGHT)
      .px(6)
      .gap(6)
      .items_center()
      .rounded(6)
      .cursor_pointer()
      .text_size(TEXT.label)
      .hover((s) => s.bg(t.hover))
      .on_click((_event, cx) => {
        this.sidebar.toggleMachine(header.machine);
        cx.notify();
      })
      .child(icon(header.folded ? "chevron-right" : "chevron-down", 12).text_color(t.dim))
      .child(icon(header.machine === null ? "monitor" : "server", 13).text_color(header.connected ? t.muted : t.dim))
      .child(
        div()
          .font_medium()
          .text_color(header.connected ? t.foreground : t.dim)
          .truncate()
          .child(header.title),
      )
      .when(questions > 0, (el) => el.child(insideCount(`machine-${name}`, questions, t)))
      .when(header.stateWord !== null, (el) =>
        el.child(
          div()
            .text_color(t.dim)
            .child(header.stateWord ?? ""),
        ),
      )
      .when(header.stopsAtLogout, (el) =>
        el.child(div().text_color(t.blocked).tooltip("Its agents stop when the connection ends").child("⚠")),
      )
      .when(header.rebuilt, (el) =>
        el.child(
          div()
            .id(`reconnect-${name}`)
            .px(6)
            .rounded(5)
            .text_color(header.repairing ? t.dim : t.accent)
            .cursor_pointer()
            .tooltip(header.repairError ?? "A different core answers there now. Connect to it.")
            .on_click((_event, cx) => {
              cx.stop_propagation();
              this.sidebar.machines.reconnect(name, this.runner);
            })
            .child(header.repairing ? "Connecting…" : header.repairError === null ? "rebuilt · Connect" : "Try again"),
        ),
      )
      .when(header.loginCommand !== null, (el) =>
        el.child(
          iconButton({
            id: `login-${name}`,
            icon: "copy",
            label: `Copy: ${header.loginCommand ?? ""}`,
            theme: t,
            onClick: (cx) => cx.write_to_clipboard(header.loginCommand ?? ""),
          }),
        ),
      )
      .child(div().flex_1())
      .when(header.machine !== null && header.connected, (el) =>
        el.child(
          iconButton({
            id: `new-space-${name}`,
            icon: "plus",
            label: `New space on ${header.title}`,
            theme: t,
            onClick: () => this.host.run("space.new", { machine: name }),
          }),
        ),
      );
  }

  /**
   * @param {string} id
   * @param {string} text
   * @param {Theme} t
   * @param {boolean} [spin]
   * @returns {Element}
   */
  note(id, text, t, spin = false) {
    return h_flex()
      .id(id)
      .h(ROW_HEIGHT)
      .pl(28)
      .gap(6)
      .items_center()
      .text_size(TEXT.label)
      .text_color(t.dim)
      .when(spin, (el) => el.child(icon("spinner", 12).spin(900)))
      .child(text);
  }

  /**
   * @param {import("../core/projects.js").Project} project
   * @param {boolean} folded
   * @param {number} count
   * @param {Theme} t
   * @param {number} questions those its fold hides
   * @param {boolean} marked whether a dragged space would join it
   * @returns {Element}
   */
  projectHeader(project, folded, count, t, questions, marked) {
    if (this.name.editing?.id === project.id) return this.name.render(t);
    const confirming = this.confirming(project.id);
    const tools = project.id !== DEFAULT_PROJECT.id && (confirming || this.hoveredProject === project.id);
    return h_flex()
      .id(`project-${project.id}`)
      .relative()
      .h(ROW_HEIGHT)
      .px(6)
      .gap(6)
      .items_center()
      .rounded(6)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_hover((over, cx) => {
        if (!over && this.hoveredProject !== project.id) return;
        this.hoveredProject = over ? project.id : null;
        cx.notify();
      })
      .on_mouse_move((event, cx) => this.drag.overProject(project.id, event, cx))
      .on_click((_event, cx) => {
        this.sidebar.toggleProject(project.id);
        cx.notify();
      })
      .child(icon(folded ? "chevron-right" : "chevron-down", 12).text_color(t.dim))
      .when(!confirming, (el) =>
        el
          .child(groupLabel(project.name.toUpperCase(), t))
          .child(badge(count, t))
          .when(questions > 0, (inner) => inner.child(insideCount(`project-${project.id}`, questions, t)))
          .child(div().flex_1().h(1).bg(t.border)),
      )
      .when(confirming, (el) =>
        el.child(
          div()
            .id(`confirm-${project.id}`)
            .flex_1()
            .min_w(0)
            .truncate()
            .text_size(TEXT.label)
            .text_color(t.blocked)
            .child("Remove? Its spaces go to Main"),
        ),
      )
      .when(tools && !confirming, (el) =>
        el.child(
          iconButton({
            id: `rename-${project.id}`,
            icon: "pencil",
            label: "Rename",
            theme: t,
            size: 12,
            onClick: (cx) => {
              this.name.open(project.id, project.name, cx);
              cx.notify();
            },
          }),
        ),
      )
      .when(tools, (el) =>
        el.child(
          iconButton({
            id: `remove-${project.id}`,
            icon: "trash",
            label: confirming ? "Click again to remove" : "Remove: its spaces go back to Main",
            theme: t,
            size: 12,
            onClick: (cx) => this.bin(project.id, cx),
          }),
        ),
      )
      .when(marked, (el) =>
        el.child(div().id(`drop-target-${project.id}`).absolute().inset(0).rounded(6).border(1).border_color(t.accent)),
      );
  }

  /**
   * A project with no space yet says how to give it one, and takes a drop like its heading.
   * @param {string} project
   * @param {Theme} t
   * @returns {Element}
   */
  emptyProject(project, t) {
    return h_flex()
      .id(`empty-${project}`)
      .h(ROW_HEIGHT)
      .pl(28)
      .items_center()
      .rounded(6)
      .text_size(TEXT.label)
      .text_color(t.dim)
      .hover((s) => s.bg(t.hover))
      .on_mouse_move((event, cx) => this.drag.overProject(project, event, cx))
      .child("Drag a space here");
  }

  /**
   * The one notice about PR status, with the command to run when there is one.
   * @param {NonNullable<SidebarModel["notice"]>} notice
   * @param {Theme} t
   * @returns {Element}
   */
  notice(notice, t) {
    return v_flex()
      .id("pr-notice")
      .mx(6)
      .my(4)
      .p(8)
      .gap(4)
      .rounded(6)
      .bg(t.hover)
      .text_size(TEXT.label)
      .text_color(t.muted)
      .child(notice.text)
      .when(notice.command !== null, (el) =>
        el.child(
          h_flex()
            .gap(6)
            .items_center()
            .child(
              div()
                .px(6)
                .py(2)
                .rounded(4)
                .bg(t.surface)
                .text_color(t.foreground)
                .child(notice.command ?? ""),
            )
            .child(
              iconButton({
                id: "pr-notice-copy",
                icon: this.copied ? "check" : "copy",
                label: "Copy the command",
                theme: t,
                onClick: (cx) => {
                  cx.write_to_clipboard(notice.command ?? "");
                  this.copied = true;
                  cx.notify();
                  cx.timer.after(COPIED_MS, (cx) => {
                    this.copied = false;
                    cx.notify();
                  });
                },
              }),
            ),
        ),
      );
  }

  /**
   * @param {SidebarModel} model
   * @param {DrawContext} draw
   * @returns {{ items: Element[], at: Map<string, number>, heads: Map<string, number> }} the list's children,
   *   where each space's group is, and where each project's heading is
   */
  items(model, { t, under, above, inside }) {
    /** @type {Element[]} */
    const items = [...above];
    /** @type {Map<string, number>} */
    const at = new Map();
    /** @type {Map<string, number>} */
    const heads = new Map();
    if (this.name.editing?.id === null) items.unshift(this.name.render(t));
    const plan = this.drag.plan();
    const dragged = this.drag.dragged();
    const groups = groupRows(model.machines.find((group) => group.machine === null)?.rows ?? []);
    /** @param {SpaceRow} row */
    const block = (row) => {
      const { id } = row.space;
      at.set(id, items.length);
      const group = groups.find((ids) => ids.includes(id)) ?? [id];
      const line = plan?.line ?? null;
      const edge =
        line !== null && line.space === group[0] && id === (line.edge === "before" ? group[0] : group.at(-1))
          ? line.edge
          : null;
      const failure = row.prFailure;
      items.push(
        v_flex()
          .id(`group-${id}`)
          .relative()
          .when(dragged !== null && group[0] === dragged, (el) => el.opacity(0.5))
          .on_size_change((size) => {
            this.drag.heights.set(id, size.height);
          })
          .on_mouse_move((event, cx) => this.drag.overSpace(id, event, cx))
          .child(this.spaceRow(row, model, t))
          .when(failure !== null, (el) =>
            el.child(
              div()
                .id(`pr-failure-${row.space.id}`)
                .pl(34)
                .h(16)
                .text_size(TEXT.caption)
                .text_color(t.dim)
                .tooltip(failure?.tooltip ?? "")
                .child(failure?.text ?? ""),
            ),
          )
          .children(under(row))
          .when(edge !== null, (el) => (edge === null ? el : el.child(dropLine(t, edge)))),
      );
    };
    if (model.notice !== null) items.push(this.notice(model.notice, t));
    for (const group of model.machines) {
      if (group.header !== null) {
        // A folded machine has no rows in its group, so its spaces are read from all there are.
        const folded = group.header.folded ? this.host.spaces().filter((space) => space.machine === group.machine) : [];
        const hidden = inside(/** @type {SpaceRow[]} */ (folded.map((space) => ({ space }))));
        items.push(this.machineHeader(group.header, t, hidden));
      }
      if (group.header?.folded === true) continue;
      if (group.machine === null && model.projects !== null) {
        for (const part of model.projects.groups) {
          const hidden = part.folded ? inside(part.rows) : 0;
          heads.set(part.project.id, items.length);
          const marked = plan?.heading === part.project.id;
          items.push(this.projectHeader(part.project, part.folded, part.rows.length, t, hidden, marked));
          if (part.folded) continue;
          for (const row of part.rows) block(row);
          if (part.rows.length === 0 && part.project.id !== DEFAULT_PROJECT.id)
            items.push(this.emptyProject(part.project.id, t));
        }
      } else for (const row of group.rows) block(row);
      if (group.placeholder === "loading") items.push(this.note(`loading-${group.machine}`, "Loading…", t, true));
      else if (group.placeholder === "unavailable")
        items.push(this.note(`unavailable-${group.machine}`, "Unavailable", t));
      else if (group.placeholder === "new-space") {
        items.push(
          h_flex()
            .id(`new-space-row-${group.machine}`)
            .h(ROW_HEIGHT)
            .pl(28)
            .items_center()
            .text_size(TEXT.label)
            .text_color(t.dim)
            .cursor_pointer()
            .hover((s) => s.text_color(t.foreground))
            .on_click(() => this.host.run("space.new", { machine: group.machine ?? "" }))
            .child("New space here"),
        );
      }
    }
    return { items, at, heads };
  }

  /**
   * @param {SidebarModel} model
   * @param {DrawContext} draw
   * @returns {Element}
   */
  render(model, draw) {
    this.drag.model = model;
    this.noticeRequest(draw.cx);
    const { items, at, heads } = this.items(model, draw);
    const shown = this.host.spaces().find((space) => space.active)?.id ?? null;
    const step = stepReveal(this.reveal, {
      shown,
      now: this.host.now(),
      clickedAt: this.clickedAt,
      at: shown === null ? null : (at.get(shown) ?? null),
    });
    this.reveal = step.state;
    if (step.scrollTo !== null) this.scroll.scroll_to_item(step.scrollTo);
    // After the shown space, so that what was just asked for or made is what ends up in view.
    const jump = this.jumpTo === "field" ? 0 : this.jumpTo === null ? undefined : heads.get(this.jumpTo.project);
    if (jump !== undefined) {
      this.scroll.scroll_to_item(jump);
      this.jumpTo = null;
    }
    return (
      v_flex()
        .id("spaces-list")
        .flex_1()
        .min_h(0)
        .px(4)
        // Room for the drop line above the first row.
        .pt(1)
        .gap(LIST_GAP)
        .overflow_y_scroll()
        .track_scroll(this.scroll)
        .on_window_mouse_move((event, cx) => this.drag.windowMove(event, cx))
        .on_window_mouse_up("left", (event, cx) => this.drag.release(event, cx))
        .children(items)
    );
  }
}
