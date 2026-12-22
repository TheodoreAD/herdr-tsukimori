// Dragging a space in the list. GPUI gives a mod pointer events and no drag payload, so the drag is kept
// here: a press becomes a drag once the pointer has moved, each row and heading says when the pointer is
// over it, and nothing changes until the release, which does what the line or the marked heading showed.
// Where that would put the space is core/moving.js.
//
// The rows and headings report only the pointer that is on them, and the order of their events against the
// list's own, which follows the pointer anywhere in the window, is not promised. So each target keeps the
// band of the window it covers, and the list drops a target the pointer is no longer within.

import { dropPlan, isDrag, sideAt } from "../core/moving.js";
import { groupRows } from "../core/worktrees.js";
import { ROW_HEIGHT } from "./ui.js";

/** @import { Context, MouseButtonEvent, MouseMoveEvent } from "gpui-kit" */
/** @import { DropPlan, Over } from "../core/moving.js" */
/** @import { Host } from "../flows/host-type.js" */
/** @import { SidebarModel, SpaceRow } from "../flows/sidebar.js" */
/** @import { createSidebar } from "../flows/sidebar.js" */

/** The gap the list leaves between its rows, in the px a mod writes. */
export const LIST_GAP = 1;

/** @typedef {{ x: number, y: number }} Point */

/**
 * @param {unknown} bounds what an event reports of an element's rectangle, in window px
 * @returns {{ width: number, height: number } | undefined}
 */
const sizeOf = (bounds) => /** @type {{ width: number, height: number } | undefined} */ (bounds);

/**
 * @param {{ local_position?: Point, bounds?: unknown }} event one of the list's own
 * @returns {boolean} whether the pointer is off the list; false when the event does not say
 */
function outside(event) {
  const at = event.local_position;
  const size = sizeOf(event.bounds);
  if (at === undefined || size === undefined) return false;
  return at.x < 0 || at.y < 0 || at.x >= size.width || at.y >= size.height;
}

/**
 * @param {Over} over
 * @returns {string} what tells one target from another
 */
const nameOf = (over) => (over.kind === "project" ? `p ${over.project}` : `s ${over.space} ${over.side}`);

export class SpaceDrag {
  /**
   * @param {Host} host
   * @param {ReturnType<typeof createSidebar>} sidebar
   * @param {(space: string, plan: DropPlan, model: SidebarModel) => void} drop carries out a release
   */
  constructor(host, sidebar, drop) {
    this.host = host;
    this.sidebar = sidebar;
    this.drop = drop;
    /** Whether a row is held down. */
    this.held = false;
    /** @type {{ space: string, start: Point } | null} the press on a space that can be dragged */
    this.pressed = null;
    /** Whether the press has become a drag. It stays true after the release, so its click is no click. */
    this.moved = false;
    /** @type {{ target: Over, top: number, bottom: number } | null} what the pointer is on, and its band */
    this.over = null;
    /** @type {Map<string, number>} each row's group element's height by space id, window px */
    this.heights = new Map();
    /** @type {SidebarModel | undefined} the model last drawn, which is what the pointer is over */
    this.model = undefined;
  }

  /** @returns {string | null} the space being dragged, null when nothing is */
  dragged() {
    return this.moved ? (this.pressed?.space ?? null) : null;
  }

  /** @returns {DropPlan | null} what a release now would do */
  plan() {
    const space = this.dragged();
    const { model, over } = this;
    if (space === null || over === null || model === undefined) return null;
    return dropPlan({
      rows: model.machines.find((group) => group.machine === null)?.rows ?? [],
      projectOfRow: model.projects?.projectOfRow ?? {},
      sort: model.spacesSort,
      dragged: space,
      over: over.target,
    });
  }

  /**
   * @param {SpaceRow} row
   * @param {MouseButtonEvent} event
   * @param {Context} cx
   */
  press(row, event, cx) {
    this.held = true;
    this.moved = false;
    this.over = null;
    this.sidebar.press(true);
    const draggable = row.tree === null && row.space.machine === null;
    this.pressed = draggable ? { space: row.space.id, start: event.position } : null;
    cx.notify();
  }

  /** Lets go of the press, whatever it was. */
  end() {
    this.held = false;
    this.pressed = null;
    this.over = null;
    this.sidebar.press(false);
  }

  /**
   * @param {Point} point
   * @param {Context} cx
   * @returns {boolean} whether there is a drag
   */
  follow(point, cx) {
    if (this.pressed === null) return false;
    if (!this.moved && isDrag(this.pressed.start, point)) {
      this.moved = true;
      cx.notify();
    }
    return this.moved;
  }

  /**
   * @param {{ target: Over, top: number, bottom: number } | null} over
   * @param {Context} cx
   */
  aim(over, cx) {
    const was = this.over === null ? "" : nameOf(this.over.target);
    this.over = over;
    if (was !== (over === null ? "" : nameOf(over.target))) cx.notify();
  }

  /**
   * The pointer moved, anywhere in the window.
   * @param {MouseMoveEvent} event the list's
   * @param {Context} cx
   */
  windowMove(event, cx) {
    if (!this.held) return;
    // The release was outside the window, which reports none.
    if (event.pressed_button !== "left") {
      this.end();
      cx.notify();
      return;
    }
    if (!this.follow(event.position, cx) || this.over === null) return;
    const gap = LIST_GAP * this.host.zoom();
    const { y } = event.position;
    if (outside(event) || y < this.over.top - gap || y > this.over.bottom + gap) this.aim(null, cx);
  }

  /**
   * The pointer is on a space's row or on what hangs beneath it.
   * @param {string} id the space of that row, a worktree's for a worktree's
   * @param {MouseMoveEvent} event
   * @param {Context} cx
   */
  overSpace(id, event, cx) {
    const size = sizeOf(event.bounds);
    if (size === undefined || !this.follow(event.position, cx)) return;
    this.heights.set(id, size.height);
    const rows = this.model?.machines.find((group) => group.machine === null)?.rows ?? [];
    const group = groupRows(rows).find((ids) => ids.includes(id));
    const head = group?.[0];
    // A space of another machine takes no drop.
    if (group === undefined || head === undefined) return this.aim(null, cx);
    const zoom = this.host.zoom();
    const heights = group.map((one) => this.heights.get(one) ?? ROW_HEIGHT * zoom);
    const side = sideAt(heights, group.indexOf(id), event.local_position.y, LIST_GAP * zoom);
    const top = event.position.y - event.local_position.y;
    this.aim({ target: { kind: "space", space: head, side }, top, bottom: top + size.height }, cx);
  }

  /**
   * The pointer is on a project's heading, or on the row that stands for its spaces when it has none.
   * @param {string} project
   * @param {MouseMoveEvent} event
   * @param {Context} cx
   */
  overProject(project, event, cx) {
    const size = sizeOf(event.bounds);
    if (size === undefined || !this.follow(event.position, cx)) return;
    const top = event.position.y - event.local_position.y;
    this.aim({ target: { kind: "project", project }, top, bottom: top + size.height }, cx);
  }

  /**
   * The button came up, anywhere in the window.
   * @param {MouseButtonEvent} event the list's
   * @param {Context} cx
   */
  release(event, cx) {
    if (!this.held) return;
    const space = this.dragged();
    const plan = outside(event) ? null : this.plan();
    this.end();
    if (space !== null && plan !== null && this.model !== undefined) this.drop(space, plan, this.model);
    cx.notify();
  }
}
