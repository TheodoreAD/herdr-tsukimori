// Cases for dragging a space: where the pointer over a group lands, and what a release there changes and
// shows. No Node imports: QuickJS loads this file.

/** @import { GoldenCase } from "../../golden-runner.js" */

// The list as drawn: Main has a (with a worktree), b and c; the project p1 has x and y. Herdr's order, the
// rows', has x between a and b.
const ROWS = ["a", "a1*", "x", "b", "c", "y"];
const OF = { x: "p1", y: "p1" };
const drop = (/** @type {string} */ dragged, /** @type {object} */ over, sort = "manual") => [{ rows: ROWS, projectOfRow: OF, sort, dragged, over }];
const on = (/** @type {string} */ space, /** @type {"before" | "after"} */ side) => ({ kind: "space", space, side });
const head = (/** @type {string} */ project) => ({ kind: "project", project });

/** @type {GoldenCase[]} */
export const cases = [
  { name: "the upper half of a lone row is before it", fn: "sideAt", args: [[26], 0, 12, 1], expect: "before" },
  { name: "its lower half is after it", fn: "sideAt", args: [[26], 0, 13, 1], expect: "after" },
  { name: "the halves are the whole group's: the foot of a short main row under a tall one is still before", fn: "sideAt", args: [[30, 100], 0, 29, 1], expect: "before" },
  { name: "a worktree's row in the upper half is before", fn: "sideAt", args: [[30, 100], 1, 33, 1], expect: "before" },
  { name: "and past the middle of the group, after", fn: "sideAt", args: [[30, 100], 1, 35, 1], expect: "after" },

  { name: "a press that slips four px is still a click", fn: "isDrag", args: [{ x: 10, y: 10 }, { x: 10, y: 14 }], expect: false },
  { name: "five px is a drag, whichever way", fn: "isDrag", args: [{ x: 10, y: 10 }, { x: 7, y: 6 }], expect: true },

  { name: "down: after b is before c, one gap and one line", fn: "dropPlan", args: drop("a", on("b", "after")), expect: { project: null, order: ["x", "b", "a", "a1", "c", "y"], line: { space: "c", edge: "before" }, heading: null } },
  { name: "the upper half of c is that same place", fn: "dropPlan", args: drop("a", on("c", "before")), expect: { project: null, order: ["x", "b", "a", "a1", "c", "y"], line: { space: "c", edge: "before" }, heading: null } },
  { name: "up: before the first", fn: "dropPlan", args: drop("c", on("a", "before")), expect: { project: null, order: ["c", "a", "a1", "x", "b", "y"], line: { space: "a", edge: "before" }, heading: null } },
  { name: "after the last of a project the line is under it", fn: "dropPlan", args: drop("a", on("c", "after")), expect: { project: null, order: ["x", "b", "c", "a", "a1", "y"], line: { space: "c", edge: "after" }, heading: null } },
  { name: "over itself nothing changes", fn: "dropPlan", args: drop("b", on("b", "after")), expect: null },
  { name: "just after the group above is where it is", fn: "dropPlan", args: drop("b", on("a", "after")), expect: null },
  { name: "just before the group below is where it is", fn: "dropPlan", args: drop("b", on("c", "before")), expect: null },
  { name: "the last of a project, after itself", fn: "dropPlan", args: drop("y", on("x", "after")), expect: null },
  { name: "into another project at a place: it joins and is ordered", fn: "dropPlan", args: drop("b", on("y", "before")), expect: { project: "p1", order: ["a", "a1", "x", "c", "b", "y"], line: { space: "y", edge: "before" }, heading: null } },
  { name: "at the end of another project", fn: "dropPlan", args: drop("a", on("y", "after")), expect: { project: "p1", order: ["x", "b", "c", "y", "a", "a1"], line: { space: "y", edge: "after" }, heading: null } },
  { name: "on another project's heading it joins, and its order stays", fn: "dropPlan", args: drop("a", head("p1")), expect: { project: "p1", order: null, line: null, heading: "p1" } },
  { name: "on its own project's heading nothing changes", fn: "dropPlan", args: drop("a", head("main")), expect: null },
  { name: "by activity, anywhere over another project marks its heading", fn: "dropPlan", args: drop("a", on("y", "after"), "recent"), expect: { project: "p1", order: null, line: null, heading: "p1" } },
  { name: "by activity, its own project takes nothing", fn: "dropPlan", args: drop("a", on("c", "after"), "recent"), expect: null },

];
