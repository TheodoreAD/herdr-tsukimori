// What the decision pages say is waiting, in the form their `waiting.json` has.
import assert from "node:assert/strict";
import test from "node:test";
import { deskCounts, deskSubjects } from "../../../config/herdr-app/mods/herdr-sessions/core/desk.js";
import { deskTotal, repoCount } from "../../../config/herdr-app/mods/herdr-sessions/shared/desk-count.js";

const OVENS = {
  topic: "ovens",
  title: "Ovens",
  questions: 2,
  blocking: 1,
  holds_up: ["No bread is baked until then."],
  minutes: 1,
  put_off: 0,
  sessions: ["ovens-job"],
};

/** @param {object[]} subjects @param {object} [more] */
const desk = (subjects, more = {}) =>
  JSON.stringify({
    schema: "desk-waiting/1",
    written: "2026-12-25T21:00:00+00:00",
    repo: "/work/bakery",
    title: "bakery",
    private: false,
    subjects,
    not_shown: 0,
    ...more,
  });

test("a subject says what waits, what it holds up and who asked", () => {
  assert.deepEqual(deskSubjects([desk([OVENS])]), {
    subjects: [
      {
        repo: "/work/bakery",
        project: "bakery",
        topic: "ovens",
        title: "Ovens",
        questions: 2,
        blocking: 1,
        holdsUp: ["No bread is baked until then."],
        minutes: 1,
        putOff: 0,
        sessions: ["ovens-job"],
      },
    ],
    hidden: 0,
  });
});

test("what holds up most comes first, over all projects, and what was put off comes last", () => {
  const files = [
    desk([{ ...OVENS, title: "Later", questions: 0, blocking: 0, put_off: 2 }, { ...OVENS, title: "Many", questions: 5, blocking: 0 }]),
    desk([{ ...OVENS, title: "Holds up" }, { ...OVENS, title: "Nothing left", questions: 0, blocking: 0 }], { title: "mill" }),
  ];
  assert.deepEqual(
    deskSubjects(files).subjects.map(({ title }) => title),
    ["Holds up", "Many", "Later"],
  );
});

for (const [what, more] of /** @type {const} */ ([
  ["is private", { private: true }],
  ["does not say whether it is", { private: undefined }],
]))
  test(`a project that ${what} gives a number and no name`, () => {
    const found = deskSubjects([desk([OVENS], { title: "secret", ...more }), desk([OVENS])]);
    assert.equal(found.hidden, 2);
    assert.equal(found.subjects.length, 1);
    assert.doesNotMatch(JSON.stringify(found), /secret/u);
  });

test("a file that is cut off, empty or of another form is passed over, and the others are read", () => {
  const files = ["", '{"schema": "desk-wai', "[]", desk([OVENS], { schema: "desk-waiting/2" }), desk([OVENS])];
  assert.equal(deskSubjects(files).subjects.length, 1);
});

test("a field that is missing or wrong is nothing, never an error", () => {
  const [one] = deskSubjects([desk([{ questions: 1, blocking: "2", sessions: [3, "", "a"] }])]).subjects;
  assert.deepEqual([one?.title, one?.topic, one?.blocking, one?.sessions], ["No subject", "", 0, ["a"]]);
});

test("the total is every question that can be answered, and each project that may be named has its own", () => {
  const counts = deskCounts([
    desk([OVENS, { ...OVENS, title: "Flour", questions: 3 }], { repo: "C:\\Work\\Bakery" }),
    desk([OVENS], { repo: "/work/secret", private: true }),
    desk([{ ...OVENS, questions: 0, put_off: 4 }], { repo: "/work/mill" }),
  ]);
  assert.deepEqual(counts, { total: 7, repos: { "c:/work/bakery": 5 } });
  assert.equal(repoCount(counts, "c:\\work\\bakery\\"), 5);
  assert.equal(repoCount(counts, "/work/secret"), 0);
});

test("a shared value that is not there or not a count shows nothing", () => {
  assert.equal(deskTotal(undefined), null);
  assert.equal(deskTotal({ total: "3" }), 0);
  assert.equal(repoCount({ repos: null }, "/work"), 0);
});
