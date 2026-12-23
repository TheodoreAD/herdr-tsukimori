// What a session asked and where it shows: core/questions.js.

const question = { id: "3f9c", title: null, text: "Which port?", choices: ["80", "8080"], recommended: 2, blocks: null, otherwise: "it waits", from: "job", file: null, at: 5, address: "t1" };
const holding = { ...question, id: "b", blocks: "the server" };

/** @type {import("../../golden-runner.js").GoldenCase[]} */
export const cases = [
  { name: "nothing published is nothing", fn: "placeQuestions", args: [undefined, ["t1"]], expect: { sessions: [], ended: [] } },
  {
    name: "each question goes to its session, in the published order, and the rest to the ended ones",
    fn: "placeQuestions",
    args: [[holding, question, { ...question, id: "c", address: "gone" }, { ...question, id: "d", address: null }], ["t1"]],
    expect: { sessions: [["t1", ["b", "3f9c"]]], ended: ["c", "d"] },
  },
  { name: "what is no question is left out", fn: "placeQuestions", args: [[null, { id: "a" }, "x"], []], expect: { sessions: [], ended: [] } },
  {
    name: "a question keeps its title, and one without any says so",
    fn: "question",
    args: [{ ...question, title: "Port", choices: [], recommended: null, otherwise: null, from: null, at: null }, ["t1"]],
    expect: { id: "3f9c", title: "Port", text: "Which port?", choices: [], recommended: null, blocks: null, otherwise: null, file: null, from: "an agent", at: null, address: "t1", reply: false },
  },
  {
    name: "the tooltip says the choices, what happens without an answer and who asks",
    fn: "questionTooltip",
    args: [question, ["t1"]],
    expect: "Which port?\n1. 80\n2. 8080 (recommended)\nWithout an answer: it waits\nFrom job",
  },
  {
    name: "one from a reply says so",
    fn: "questionTooltip",
    args: [{ id: "reply-1", text: "Merge it?", from: null, address: "t1", reply: true }, ["t1"]],
    expect: "Merge it?\nAt the end of its last reply",
  },
  {
    name: "and for an ended session how to answer it",
    fn: "questionTooltip",
    args: [{ ...question, choices: [], recommended: null, otherwise: null }, []],
    expect: "Which port?\nFrom job. Its session has ended. Answer 3f9c in any session.",
  },
  { name: "a session at rest with a question waits", fn: "waitsForUser", args: ["done", [question]], expect: true },
  { name: "one that works on waits when a question holds up other work", fn: "waitsForUser", args: ["working", [question, holding]], expect: true },
  { name: "and not otherwise", fn: "waitsForUser", args: ["working", [question]], expect: false },
  { name: "a blocked one waits without a question", fn: "waitsForUser", args: ["blocked", []], expect: true },
  { name: "one at rest with nothing asked does not", fn: "waitsForUser", args: ["idle", []], expect: false },
  { name: "an idle session with a question needs the user", fn: "shownStatus", args: ["idle", [question]], expect: "blocked" },
  { name: "so does a done one", fn: "shownStatus", args: ["done", [question]], expect: "blocked" },
  { name: "done with nothing asked is done", fn: "shownStatus", args: ["done", []], expect: "done" },
  { name: "a working one stays working", fn: "shownStatus", args: ["working", [holding]], expect: "working" },
  { name: "a dismissed question leaves the list and is remembered once", fn: "dismiss", args: ["b", [{ id: "a" }, { id: "b" }], ["b", "c"]], expect: { published: [{ id: "a" }], dismissed: ["c", "b"] } },
  { name: "with nothing published or remembered", fn: "dismiss", args: ["b", null, null], expect: { published: [], dismissed: ["b"] } },
  { name: "a short question opens a card of the least height", fn: "cardHeight", args: [{ id: "a", text: "Go?" }], expect: 140 },
  { name: "a very long one opens at the most, and scrolls", fn: "cardHeight", args: [{ id: "a", text: "word ".repeat(600) }], expect: 520 },
];
