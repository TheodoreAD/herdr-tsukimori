// Cases for the chosen view of the list: how it is read, how the old tab and order are taken over, whether
// somebody waits, and what the top row's width lets the views say. No Node imports: QuickJS loads this file.

/** @import { GoldenCase } from "../../golden-runner.js" */

const kept = (/** @type {object} */ over) => ({ saved: null, tab: null, spacesSort: null, setting: "spaces", ...over });
const agent = (/** @type {string} */ address, /** @type {string} */ status) => ({ address, status, pinned: false });
const live = (/** @type {string} */ address, /** @type {string} */ parent, /** @type {string} */ status) => ({ address, parent, state: "live", status });

/** @type {GoldenCase[]} */
export const cases = [
  { name: "the old tab of agents is Waiting", fn: "takenOver", args: ["agents", "manual"], expect: "waiting" },
  { name: "and it wins over the old order", fn: "takenOver", args: ["agents", "recent"], expect: "waiting" },
  { name: "else the old order by activity is Recent", fn: "takenOver", args: ["spaces", "recent"], expect: "recent" },
  { name: "the order alone says it too", fn: "takenOver", args: [null, "recent"], expect: "recent" },
  { name: "the user's own order says nothing, so the setting goes on", fn: "takenOver", args: ["spaces", "manual"], expect: null },
  { name: "nothing kept says nothing", fn: "takenOver", args: [null, null], expect: null },

  { name: "nothing kept starts where the setting says", fn: "viewOf", args: [kept({ setting: "waiting" })], expect: "waiting" },
  { name: "the old tab wins over the setting", fn: "viewOf", args: [kept({ tab: "agents", setting: "recent" })], expect: "waiting" },
  { name: "the old order wins over the setting", fn: "viewOf", args: [kept({ spacesSort: "recent", setting: "waiting" })], expect: "recent" },
  { name: "an old order of the user's own leaves it to the setting", fn: "viewOf", args: [kept({ tab: "spaces", spacesSort: "manual", setting: "recent" })], expect: "recent" },
  { name: "a chosen view wins over all of them", fn: "viewOf", args: [kept({ saved: "spaces", tab: "agents", spacesSort: "recent", setting: "waiting" })], expect: "spaces" },
  { name: "a chosen view that is none is as if nothing were chosen", fn: "viewOf", args: [kept({ saved: "agents", spacesSort: "recent" })], expect: "recent" },

  { name: "an agent that is blocked waits", fn: "anyoneWaits", args: [[agent("t1", "working"), agent("t2", "blocked")], [], []], expect: true },
  { name: "so does a question that holds up work", fn: "anyoneWaits", args: [[agent("t1", "idle")], [], ["t1"]], expect: true },
  { name: "and a sub-agent's, for the session that started it", fn: "anyoneWaits", args: [[agent("t1", "idle")], [live("t9", "t1", "working")], ["t9"]], expect: true },
  { name: "and a sub-agent that is blocked", fn: "anyoneWaits", args: [[agent("t1", "working")], [live("t9", "t1", "blocked")], []], expect: true },
  { name: "done, working and idle wait for nobody", fn: "anyoneWaits", args: [[agent("t1", "done"), agent("t2", "working"), agent("t3", "idle")], [], []], expect: false },
  { name: "with no agent nobody waits", fn: "anyoneWaits", args: [[], [], ["t1"]], expect: false },

  { name: "room for every word", fn: "viewWords", args: [215], expect: "words" },
  { name: "one px less says the chosen one alone", fn: "viewWords", args: [214], expect: "chosen" },
];
