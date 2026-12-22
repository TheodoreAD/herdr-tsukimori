// What waits for the person: core/needs-you.js.

const question = { id: "3f9c", text: "Which port?", choices: ["80", "8080"], recommended: 2, blocks: null, otherwise: "it waits", from: "job", file: null, at: 5, address: "t1" };
const working = { address: "t1", status: "working", title: "Driver" };
const blocked = { address: "t2", status: "blocked", title: "Merge" };

/** @type {import("../../golden-runner.js").GoldenCase[]} */
export const cases = [
  { name: "nothing waits", fn: "needsYou", args: [undefined, [working], true], expect: [] },
  {
    name: "a question says its choices, what happens without an answer and who asks",
    fn: "needsYou",
    args: [[question], [working], true],
    expect: [
      {
        id: "question-3f9c",
        text: "Which port?",
        under: "from job",
        tooltip: "Which port?\n1. 80\n2. 8080 (recommended)\nWithout an answer: it waits\nFrom job",
        urgent: false,
        at: 5,
        address: "t1",
      },
    ],
  },
  {
    name: "what holds up work comes first, then agents at a dialog, then the rest",
    fn: "needsYouIds",
    args: [[{ ...question, id: "b", blocks: "the server" }, question], [working, blocked], true],
    expect: ["question-b: holds up the server", "dialog-t2: waits at a dialog in its tab", "question-3f9c: from job"],
  },
  {
    name: "agents at a dialog are left out where the list below has them",
    fn: "needsYouIds",
    args: [[question], [working, blocked], false],
    expect: ["question-3f9c: from job"],
  },
  {
    name: "a question whose session has no tab leads nowhere and says how to answer it",
    fn: "needsYou",
    args: [[{ ...question, choices: [], recommended: null, otherwise: null }], [blocked], false],
    expect: [
      {
        id: "question-3f9c",
        text: "Which port?",
        under: "from job",
        tooltip: "Which port?\nFrom job, which has no tab now. Answer 3f9c in any session.",
        urgent: false,
        at: 5,
        address: null,
      },
    ],
  },
  { name: "what is no question is left out", fn: "needsYouIds", args: [[null, { id: "a" }, "x"], [], true], expect: [] },
];
