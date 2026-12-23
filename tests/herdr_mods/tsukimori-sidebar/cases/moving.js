// Cases for moving a space: where the pointer over a group lands, what a release there changes and shows,
// and what a space's menu offers. No Node imports: QuickJS loads this file.

/** @import { GoldenCase } from "../../golden-runner.js" */

// The list as drawn: Main has a (with a worktree), b and c; the project p1 has x and y. Herdr's order, the
// rows', has x between a and b.
const ROWS = ["a", "a1*", "x", "b", "c", "y"];
const OF = { x: "p1", y: "p1" };
const drop = (/** @type {string} */ dragged, /** @type {object} */ over, sort = "manual") => [{ rows: ROWS, projectOfRow: OF, sort, dragged, over }];
const on = (/** @type {string} */ space, /** @type {"before" | "after"} */ side) => ({ kind: "space", space, side });
const head = (/** @type {string} */ project) => ({ kind: "project", project });

const PROJECTS = [
  { id: "main", name: "Main" },
  { id: "p1", name: "Work" },
];
const MOVES = [{ kind: "up" }, { kind: "down" }, { kind: "rule" }];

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

  { name: "a space in the middle goes up and down within its project", fn: "moveOffer", args: [ROWS, OF, "manual", "b"], expect: { current: "main", up: "a", down: "c" } },
  { name: "the first of a project cannot go up", fn: "moveOffer", args: [ROWS, OF, "manual", "x"], expect: { current: "p1", up: null, down: "y" } },
  { name: "the last cannot go down, past another project's space", fn: "moveOffer", args: [ROWS, OF, "manual", "c"], expect: { current: "main", up: "b", down: null } },
  { name: "by activity it goes neither way", fn: "moveOffer", args: [ROWS, OF, "recent", "b"], expect: { current: "main", up: null, down: null } },

  {
    name: "the menu: the moves, a line, every project with a tick at the current one, a new one",
    fn: "moveEntries",
    args: [{ up: true, down: true, projects: PROJECTS, current: "p1" }],
    expect: [...MOVES, { kind: "project", id: "main", name: "Main", ticked: false }, { kind: "project", id: "p1", name: "Work", ticked: true }, { kind: "new" }],
  },
  { name: "with only Main no project is listed", fn: "moveEntries", args: [{ up: true, down: true, projects: [PROJECTS[0]], current: "main" }], expect: [...MOVES, { kind: "new" }] },
  { name: "with no move there is no line", fn: "moveEntries", args: [{ up: false, down: false, projects: [PROJECTS[0]], current: "main" }], expect: [{ kind: "new" }] },

  { name: "a fresh request to move a space", fn: "readRequest", args: [{ what: "move-up", at: 9000, space: "a" }, 10000], expect: { what: "move-up", at: 9000, space: "a" } },
  { name: "an old one is from before", fn: "readRequest", args: [{ what: "move-up", at: 1000, space: "a" }, 10000], expect: null },
  { name: "a new project names the space that goes into it", fn: "readRequest", args: [{ what: "new-project", at: 10000, space: "a" }, 10000], expect: { what: "new-project", at: 10000, space: "a" } },
  { name: "and without one is nothing", fn: "readRequest", args: [{ what: "new-project", at: 10000 }, 10000], expect: null },
  { name: "a move without a space, and a join without a project, are nothing", fn: "readRequests", args: [[{ what: "move-down", at: 1 }, { what: "to-project", at: 1, space: "a" }, { what: "other", at: 1, space: "a" }, 7, null], 1], expect: [null, null, null, null, null] },
];
