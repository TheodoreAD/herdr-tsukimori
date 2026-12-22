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
    expect: { id: "3f9c", title: "Port", text: "Which port?", choices: [], recommended: null, blocks: null, otherwise: null, file: null, from: "an agent", at: null, address: "t1" },
  },
  {
    name: "the tooltip says the choices, what happens without an answer and who asks",
    fn: "questionTooltip",
    args: [question, ["t1"]],
    expect: "Which port?\n1. 80\n2. 8080 (recommended)\nWithout an answer: it waits\nFrom job",
  },
  {
    name: "and for an ended session how to answer it",
    fn: "questionTooltip",
    args: [{ ...question, choices: [], recommended: null, otherwise: null }, []],
    expect: "Which port?\nFrom job. Its session has ended. Answer 3f9c in any session.",
  },
  { name: "work stands still when one question holds it up", fn: "holdsUp", args: [[question, holding]], expect: true },
  { name: "and not otherwise", fn: "holdsUp", args: [[question]], expect: false },
  { name: "an idle session that holds up work needs the user", fn: "shownStatus", args: ["idle", [holding]], expect: "blocked" },
  { name: "so does a done one", fn: "shownStatus", args: ["done", [holding]], expect: "blocked" },
  { name: "a working one stays working", fn: "shownStatus", args: ["working", [holding]], expect: "working" },
  { name: "a question that holds up nothing changes nothing", fn: "shownStatus", args: ["idle", [question]], expect: "idle" },
  { name: "a short question opens a card of the least height", fn: "cardHeight", args: [{ id: "a", text: "Go?" }], expect: 144 },
  { name: "a very long one opens at the most, and scrolls", fn: "cardHeight", args: [{ id: "a", text: "word ".repeat(600) }], expect: 520 },
];
