// Moving a space, by a drag or by its row's menu: where a pointer over a group would put it, whether that
// changes anything, what the line or the marked heading shows, and what the menu offers. A space is a main
// space here, and its worktrees go with it (core/worktrees.js).

import { DEFAULT_PROJECT } from "./projects.js";
import { groupOrder, groupRows } from "./worktrees.js";

/** @typedef {"before" | "after"} Side */
/** @typedef {"manual" | "recent"} Sort */
/** @typedef {{ space: { id: string }, tree: string | null }} Row */

/** @typedef {{ kind: "space", space: string, side: Side } | { kind: "project", project: string }} Over what the pointer is on */

/**
 * @typedef {object} DropPlan what a release does, and what shows it
 * @property {string | null} project the project the space joins, null when it stays in its own
 * @property {string[] | null} order every row's id in the new order, null when the order stays
 * @property {{ space: string, edge: Side } | null} line the group the line is drawn at, and at which end of it
 * @property {string | null} heading the project whose heading is marked
 */

/** A press that has moved this far with the button held is a drag, in window px. */
export const DRAG_DISTANCE = 5;

/**
 * @param {{ x: number, y: number }} start where the press was
 * @param {{ x: number, y: number }} point where the pointer is
 * @returns {boolean} whether the press has become a drag
 */
export const isDrag = (start, point) => Math.hypot(point.x - start.x, point.y - start.y) >= DRAG_DISTANCE;

/**
 * @param {readonly number[]} heights the heights of a group's rows: its main space's, then its worktrees'
 * @param {number} index the row the pointer is over
 * @param {number} y the pointer's height within that row
 * @param {number} gap between two rows, in the heights' unit
 * @returns {Side} before the group in its upper half, after it in the lower
 */
export function sideAt(heights, index, y, gap) {
  const sum = (/** @type {readonly number[]} */ list) => list.reduce((total, one) => total + one + gap, 0);
  return sum(heights.slice(0, index)) + y < (sum(heights) - gap) / 2 ? "before" : "after";
}

/**
 * @param {Readonly<Record<string, string>>} projectOfRow empty with only Main
 * @param {string} id
 * @returns {string}
 */
const projectIn = (projectOfRow, id) => projectOfRow[id] ?? DEFAULT_PROJECT.id;

/**
 * @param {readonly Row[]} rows
 * @param {Readonly<Record<string, string>>} projectOfRow
 * @param {string} project
 * @returns {string[]} the main spaces of a project, in the order they are drawn
 */
function headsOf(rows, projectOfRow, project) {
  return groupRows(rows)
    .map((group) => group[0] ?? "")
    .filter((id) => projectIn(projectOfRow, id) === project);
}

/**
 * @typedef {Readonly<{ rows: readonly Row[], projectOfRow: Readonly<Record<string, string>>, sort: Sort,
 *   dragged: string, over: Over }>} Drag this computer's rows in the list's order, the main space dragged, and
 *   what the pointer is on, a space named by the main space of its group
 */

/**
 * @param {Drag} drag
 * @returns {DropPlan | null} null when a release there would change nothing
 */
export function dropPlan({ rows, projectOfRow, sort, dragged, over }) {
  const from = projectIn(projectOfRow, dragged);
  const project = over.kind === "project" ? over.project : projectIn(projectOfRow, over.space);
  const joins = project === from ? null : project;
  // On a heading, and in an order by activity, a place means nothing: only the project can change.
  if (over.kind === "project" || sort === "recent")
    return joins === null ? null : { project: joins, order: null, line: null, heading: joins };

  const heads = headsOf(rows, projectOfRow, project);
  const slot = heads.indexOf(over.space) + (over.side === "after" ? 1 : 0);
  const before = heads[slot] ?? null;
  const at = heads.indexOf(dragged);
  if (joins === null && (before === dragged || before === (heads[at + 1] ?? null))) return null;
  // The gap between two groups is one place, said one way: before the second.
  const anchor = before ?? heads.at(-1) ?? over.space;
  const edge = before === null ? "after" : "before";
  return {
    project: joins,
    order: groupOrder(rows, dragged, anchor, edge),
    line: { space: anchor, edge },
    heading: null,
  };
}

/**
 * @typedef {object} MoveOffer
 * @property {string} current the project the space is in
 * @property {string | null} up the main space to go before, null where it cannot go up
 * @property {string | null} down the main space to go after, null where it cannot go down
 */

/**
 * @param {readonly Row[]} rows
 * @param {Readonly<Record<string, string>>} projectOfRow
 * @param {Sort} sort
 * @param {string} space a main space
 * @returns {MoveOffer} where it can go within its project; nowhere in an order by activity
 */
export function moveOffer(rows, projectOfRow, sort, space) {
  const current = projectIn(projectOfRow, space);
  const heads = sort === "manual" ? headsOf(rows, projectOfRow, current) : [];
  const at = heads.indexOf(space);
  return {
    current,
    up: at > 0 ? (heads[at - 1] ?? null) : null,
    down: at === -1 ? null : (heads[at + 1] ?? null),
  };
}

/**
 * @typedef {{ kind: "up" } | { kind: "down" } | { kind: "rule" } | { kind: "new" }
 *   | { kind: "project", id: string, name: string, ticked: boolean }} MoveEntry a line of the move menu
 */

/**
 * @typedef {Readonly<{ up: boolean, down: boolean, projects: readonly { id: string, name: string }[],
 *   current: string }>} Offered whether it can move up and down, every project Main included, and its own
 */

/**
 * @param {Offered} offered
 * @returns {MoveEntry[]} the moves, a line between them and the rest when there are any, the projects when
 *   there is one besides Main, and "New project…"
 */
export function moveEntries({ up, down, projects, current }) {
  /** @type {MoveEntry[]} */
  const moves = [];
  if (up) moves.push({ kind: "up" });
  if (down) moves.push({ kind: "down" });
  if (moves.length > 0) moves.push({ kind: "rule" });
  const listed = projects.length > 1 ? projects : [];
  return [
    ...moves,
    ...listed.map(({ id, name }) => ({ kind: /** @type {const} */ ("project"), id, name, ticked: id === current })),
    { kind: "new" },
  ];
}
