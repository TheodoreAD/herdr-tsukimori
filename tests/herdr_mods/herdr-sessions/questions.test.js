// The questions agents put on the user's list: which are open, in what order, and which terminal asked.
import assert from "node:assert/strict";
import test from "node:test";
import { questionOf } from "../../../config/herdr-app/mods/herdr-sessions/core/questions.js";
import { createQuestions, QUESTIONS_FOLDER } from "../../../config/herdr-app/mods/herdr-sessions/flows/questions.js";
import { createFakeHost, createMemoryFiles } from "./support/fake-host.js";

const FOLDER = `/home/test/${QUESTIONS_FOLDER}`;
const SESSIONS = new Map([["t1", { pid: 1, sessionId: "one" }]]);

/** What `sessions.py ask` writes. @param {string} id @param {Record<string, unknown>} [over] */
const asked = (id, over = {}) =>
  JSON.stringify({
    id,
    state: "open",
    question: `Question ${id}?`,
    choices: ["80", "8080"],
    recommended: 2,
    blocks: null,
    otherwise: "it waits",
    asked_by: null,
    file: null,
    session: "one",
    session_name: "the driver",
    terminal: "t1",
    started: "2026-12-22T10:00:00+00:00",
    ...over,
  });

/** @param {Record<string, string>} files */
function list(files) {
  const fs = createMemoryFiles(Object.fromEntries(Object.entries(files).map(([name, text]) => [`${FOLDER}/${name}`, text])));
  /** @type {string[]} */
  const read = [];
  const { host } = createFakeHost({
    listDir: fs.listDir,
    readText: async (path) => {
      read.push(path.slice(FOLDER.length + 1));
      return fs.readText(path);
    },
  });
  return { fs, read, questions: createQuestions(host) };
}

test("open ones are listed, what holds up work first and then the oldest", async () => {
  const { questions } = list({
    "a.json": asked("a", { started: "2026-12-22T11:00:00+00:00" }),
    "b.json": asked("b"),
    "c.json": asked("c", { blocks: "the server", started: "2026-12-22T12:00:00+00:00" }),
    "d.json": asked("d", { state: "answer", said: "8080" }),
  });
  assert.deepEqual((await questions.read(SESSIONS)).map((one) => one.id), ["c", "b", "a"]);
});

test("a question leads to the tab of the session that asked, and names the one it was passed on for", async () => {
  const { questions } = list({ "a.json": asked("a", { asked_by: "job" }), "b.json": asked("b", { session: "gone" }) });
  const found = await questions.read(SESSIONS);
  assert.deepEqual(found.map(({ id, address, from }) => ({ id, address, from })), [
    { id: "a", address: "t1", from: "job" },
    { id: "b", address: null, from: "the driver" },
  ]);
  assert.equal(found[0]?.at, Date.UTC(2026, 11, 22, 10));
});

test("one that is settled leaves the list, and is not read again", async () => {
  const { fs, read, questions } = list({ "a.json": asked("a") });
  assert.equal((await questions.read(SESSIONS)).length, 1);
  fs.files.set(`${FOLDER}/a.json`, asked("a", { state: "moot" }));
  assert.deepEqual(await questions.read(SESSIONS), []);
  await questions.read(SESSIONS);
  assert.deepEqual(read, ["a.json", "a.json"]);
});

test("without the skill, and with a file half written, there is nothing and no error", async () => {
  assert.deepEqual(await list({}).questions.read(SESSIONS), []);
  const { fs, questions } = list({ "a.json": '{"id": "a", "sta', "a.part": asked("a") });
  assert.deepEqual(await questions.read(SESSIONS), []);
  fs.files.set(`${FOLDER}/a.json`, asked("a"));
  assert.equal((await questions.read(SESSIONS)).length, 1, "read again once it is whole");
});

test("what is missing or wrong in a record is left out", () => {
  const found = questionOf('{"id": "a", "state": "open", "question": "Which\\n port?", "choices": ["80"], "recommended": 4, "started": "today"}');
  assert.deepEqual(found, {
    kind: "open",
    session: null,
    question: { id: "a", title: null, text: "Which port?", choices: ["80"], recommended: null, blocks: null, otherwise: null, from: null, file: null, at: null },
  });
  const titled = questionOf('{"id": "a", "state": "open", "question": "Which port?", "title": " The\\n port "}');
  assert.equal(titled.kind === "open" && titled.question.title, "The port");
  assert.deepEqual(questionOf("[]"), { kind: "unreadable" });
});
