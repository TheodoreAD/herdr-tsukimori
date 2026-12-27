// Who stands where in the clearing, how the stag walks and what the festival's programme is.
import assert from "node:assert/strict";
import test from "node:test";
import { actAt, NIGHT, night } from "../../../config/herdr-app/mods/tsukimori-clearing/core/festival.js";
import { arrange, groves, keepsOpen, tally } from "../../../config/herdr-app/mods/tsukimori-clearing/core/meadow.js";
import { ago, entries, following, withPutOff } from "../../../config/herdr-app/mods/tsukimori-clearing/core/queue.js";
import { STRIDE } from "../../../config/herdr-app/mods/tsukimori-clearing/core/sprites.js";
import {
  grown,
  isOver,
  isStill,
  plan,
  stagAt,
  TICK_MS,
} from "../../../config/herdr-app/mods/tsukimori-clearing/core/walk.js";
import { agent, space } from "./support/fake-host.js";

const NOTHING = { terminals: [], published: undefined, models: undefined };
const SPIRIT = 15; // pixels: the width of a creature
const DANCER = 30; // the same in the festival

test("a space with agents is a grove, in the sidebar's order, and one without is not there", () => {
  const all = groves({
    ...NOTHING,
    agents: [agent("t1", "b"), agent("t2", "a")],
    spaces: [space("a", "river"), space("empty", "empty"), space("b", "atlas")],
  });
  assert.deepEqual(
    all.map(({ name, sessions }) => [name, sessions.map((one) => one.address)]),
    [
      ["river", ["t2"]],
      ["atlas", ["t1"]],
    ],
  );
});

test("a session that another one started stands after it, whatever space it works in", () => {
  const [first, ...others] = groves({
    ...NOTHING,
    agents: [agent("t1", "a"), agent("t2", "a"), agent("t3", "b")],
    spaces: [space("a", "river"), space("b", "atlas")],
    terminals: [
      { address: "t3", parent: "t1" },
      { address: "t9", parent: "t1" }, // has no agent
      { address: "t2", parent: "gone" }, // its starter has been closed
    ],
  });
  assert.deepEqual(others, []);
  assert.deepEqual(
    first?.sessions.map((one) => [one.address, one.starter, one.home]),
    [
      ["t1", null, "river"],
      ["t3", "agent t1", "atlas"],
      ["t2", null, "river"],
    ],
  );
});

test("a session at rest that asked something needs the user, one that works on does not", () => {
  const [grove] = groves({
    ...NOTHING,
    agents: [agent("t1", "a", { status: "done" }), agent("t2", "a", { status: "working" }), agent("t3", "a", { status: "idle" })],
    spaces: [space("a", "river")],
    questions: [{ address: "t1" }, { address: "t2" }, { address: null }],
  });
  assert.deepEqual(grove?.sessions.map((one) => one.status), ["blocked", "working", "idle"]);
});

test("two sessions that name each other as their starter both show, once", () => {
  const all = groves({
    ...NOTHING,
    agents: [agent("t1", "a"), agent("t2", "a")],
    spaces: [space("a", "river")],
    terminals: [
      { address: "t1", parent: "t2" },
      { address: "t2", parent: "t1" },
    ],
  });
  assert.deepEqual(
    all.flatMap((grove) => grove.sessions.map((one) => one.address)),
    ["t1", "t2"],
  );
});

test("a named tab names the session, and otherwise its title without the mark before it", () => {
  const all = groves({
    ...NOTHING,
    agents: [
      agent("t1", "a", { title: "✳ Fix the login" }),
      agent("t2", "a", { title: "zsh" }),
      agent("t3", "a", { title: "" }),
    ],
    spaces: [space("a", "river", [{ id: "tab-t2", name: "Release notes", named: true }])],
  });
  assert.deepEqual(
    all[0]?.sessions.map((one) => one.name),
    ["Fix the login", "Release notes", "Claude"],
  );
});

test("seven subagents are drawn and the rest are a number; one without a model runs on its session's", () => {
  const some = Array.from({ length: 9 }, (_, i) => ({ id: `s${i}`, name: `Reader ${i}`, model: i === 0 ? "haiku" : null }));
  const [grove] = groves({
    ...NOTHING,
    agents: [agent("t1", "a")],
    spaces: [space("a", "river")],
    published: { t1: some },
    models: { t1: { model: "opus", effort: "medium" } },
  });
  const session = grove?.sessions[0];
  assert.equal(session?.more, 2);
  assert.deepEqual(
    session?.helpers.map((one) => one.runs),
    [{ model: "haiku", effort: null }, ...Array.from({ length: 6 }, () => ({ model: "opus", effort: "medium" }))],
  );
});

/** @param {number} spaces @param {number} each */
const crowd = (spaces, each) =>
  groves({
    ...NOTHING,
    agents: Array.from({ length: spaces * each }, (_, i) => agent(`t${i}`, `s${i % spaces}`)),
    spaces: Array.from({ length: spaces }, (_, i) => space(`s${i}`, `space ${i}`)),
  });

for (const [left, right] of /** @type {const} */ ([
  [20, 780],
  [80, 720],
  [190, 610],
])) {
  test(`between ${left} and ${right} everybody is inside, nobody on another, and who has no room is counted`, () => {
    for (const [spaces, each] of /** @type {const} */ ([
      [1, 1],
      [6, 2],
      [3, 7],
      [12, 1],
      [2, 20],
      [9, 9],
    ])) {
      const { signs, places, hidden } = arrange(crowd(spaces, each), left, right);
      const what = `${spaces} spaces of ${each}`;
      assert.equal(places.length + hidden.length, spaces * each, what);
      for (const { x } of places) assert.ok(x - SPIRIT / 2 >= left && x + SPIRIT / 2 <= right, `${what}: ${x}`);
      const all = [...places, ...signs];
      for (const [i, one] of all.entries())
        for (const other of all.slice(i + 1))
          assert.ok(Math.abs(one.x - other.x) >= SPIRIT || Math.abs(one.y - other.y) >= SPIRIT, `${what}: on each other`);
    }
  });
}

for (const [spaces, each] of /** @type {const} */ ([
  [7, 2],
  [8, 3],
  [6, 5],
])) {
  test(`${spaces * each} sessions in ${spaces} spaces all have a place in half a window`, () => {
    assert.deepEqual(arrange(crowd(spaces, each), 190, 610).hidden, []);
  });
}

test("where there is no room, who sleeps is left out and who needs you never is", () => {
  const all = crowd(9, 9);
  const sessions = all.flatMap((grove) => grove.sessions);
  for (const [i, one] of sessions.entries()) one.status = i % 4 === 0 ? "idle" : "working";
  const last = sessions.at(-1);
  assert.ok(last);
  last.status = "blocked";
  const { places, hidden } = arrange(all, 190, 610);
  assert.ok(hidden.length > 0);
  assert.ok(places.some(({ session }) => session.address === last.address));
  assert.ok(places.every(({ session }) => session.status !== "idle"));
});

test("no lights lead to a session whose starter found no room", () => {
  const all = crowd(9, 9);
  const grove = all[0];
  const [starter, started] = grove?.sessions.slice(3) ?? [];
  assert.ok(starter && started);
  starter.status = "idle";
  started.starter = starter.name;
  const { places } = arrange(all, 190, 610);
  assert.ok(!places.some(({ session }) => session.address === starter.address));
  assert.equal(places.find(({ session }) => session.address === started.address)?.from, null);
});

test("one that needs you stands further forward than anybody in its row", () => {
  const all = crowd(1, 5);
  const third = all[0]?.sessions[2];
  assert.ok(third);
  third.status = "blocked";
  const { places } = arrange(all, 20, 780);
  const y = places.map((place) => place.y);
  assert.equal(Math.max(...y), places[2]?.y);
  assert.equal(y.filter((one) => one === places[2]?.y).length, 1);
});

test("the count in the bar is by state", () => {
  const all = crowd(2, 2);
  const one = all[1]?.sessions[0];
  assert.ok(one);
  one.status = "blocked";
  assert.deepEqual(tally(all, new Set([one.address])), { working: 3, blocked: 1, done: 0, idle: 0, later: 0, safe: 0 });
  assert.deepEqual(tally(all, new Set()), { working: 3, blocked: 0, done: 0, idle: 0, later: 1, safe: 0 }, "put off");
});

const SAVED = { files: 0, commits: 0 };

for (const [what, [subagents, workers, unsaved], reasons] of /** @type {const} */ ([
  ["nothing", [0, 0, SAVED], []],
  ["files and a commit", [0, 0, { files: 2, commits: 1 }], ["2 files not committed", "1 commit on no remote"]],
  ["a subagent and a worker", [1, 1, SAVED], ["1 subagent at work", "1 session it started"]],
  ["git that did not answer", [0, 0, undefined], ["not known whether its work is saved"]],
  ["an answer in a form not known here", [0, 0, { files: 0 }], ["not known whether its work is saved"]],
]))
  test(`what keeps a session open: ${what}`, () => assert.deepEqual(keepsOpen(subagents, workers, unsaved), reasons));

test("only a session that has finished, asks nothing and is nobody's worker can be safe to close", () => {
  const all = groves({
    ...NOTHING,
    agents: [
      agent("read", "a", { status: "idle" }),
      agent("unread", "a", { status: "done" }),
      agent("asks", "a", { status: "idle" }),
      agent("works", "a"),
      agent("driver", "a", { status: "idle" }),
      agent("worker", "a", { status: "idle" }),
    ],
    spaces: [space("a", "river")],
    terminals: [{ address: "worker", parent: "driver" }],
    questions: [{ address: "asks" }],
    unsaved: Object.fromEntries(["read", "unread", "asks", "works", "driver", "worker"].map((one) => [one, SAVED])),
    drivers: Object.fromEntries(["read", "unread", "asks", "works", "driver"].map((one) => [one, { own: true }])),
  });
  const keeps = Object.fromEntries(all.flatMap((grove) => grove.sessions.map((one) => [one.address, one.keeps])));
  assert.deepEqual(keeps, { read: [], unread: [], asks: null, works: null, driver: ["1 session it started"], worker: null });
  assert.equal(tally(all, new Set(["asks"])).safe, 2);
  assert.equal(tally(all, new Set(["asks"])).done, 1, "and still to be read");
  assert.equal(tally(all, new Set(["asks"])).idle, 2, "the driver and the worker");
});

for (const [what, started, said, driver, closes] of /** @type {const} */ ([
  ["the person's own", false, { own: true }, null, true],
  ["started by one that still runs", true, { own: false, name: "main", here: true }, { name: "main", here: true }, false],
  ["started by one that is gone", false, { own: false, name: "main", here: false }, { name: "main", here: false }, false],
  ["started by one nobody can name", false, { own: false, name: null, here: false }, { name: null, here: false }, false],
  ["handed over by the one that started it", true, { own: true }, null, true],
  ["not told, with one that Herdr names", true, undefined, { name: "agent main", here: true }, false],
  ["not told at all", false, undefined, null, false],
]))
  test(`a finished and saved session, ${what}: ${closes ? "the person may close it" : "it is not offered"}`, () => {
    const [grove] = groves({
      ...NOTHING,
      agents: [agent("main", "a"), agent("one", "a", { status: "idle" })],
      spaces: [space("a", "river")],
      terminals: started ? [{ address: "one", parent: "main" }] : [],
      unsaved: { one: SAVED },
      drivers: said === undefined ? {} : { one: said },
    });
    const one = grove?.sessions.find((session) => session.address === "one");
    assert.deepEqual(one?.driver, driver);
    assert.equal(one?.keeps?.length === 0, closes);
  });

const ASKED = [
  { address: "t1", id: "q1", title: "Which port?", text: "80 or 8080?", blocks: null, at: 100 },
  { address: "t2", id: "q2", title: null, text: "Ship it?", blocks: "the release", at: 300 },
  { address: "t4", id: "q4", title: "Colour?", text: "Red?", blocks: null, at: 50 },
  { address: "t5", id: "q5", title: "Tag now?", text: "Now?", blocks: "two workers", at: 200 },
  { address: "t1", id: "q6", title: "Same?", text: "Same?", blocks: null, at: 400 },
  { address: "gone", id: "q9", title: "Lost", text: "Lost?", blocks: null, at: 1 },
];

test("what waits: dialogs and what holds up work first, then the oldest; one at work waits only when it holds up others", () => {
  const all = groves({
    ...NOTHING,
    agents: [
      agent("t1", "a", { status: "idle" }),
      agent("t2", "a", { status: "done" }),
      agent("t3", "a", { status: "blocked" }),
      agent("t4", "a", { status: "working" }),
      agent("t5", "a", { status: "working" }),
    ],
    spaces: [space("a", "river")],
    questions: ASKED,
  });
  const waiting = entries(all, ASKED);
  assert.deepEqual(
    waiting.map((one) => [one.key, one.title, one.text]),
    [
      ["dialog:t3", "A dialog waits in its terminal", null],
      ["q5", "Tag now?", "Now?"],
      ["q2", "Ship it?", null],
      ["q1", "Which port?", "80 or 8080?"],
      ["q6", "Same?", null],
    ],
  );
  assert.equal(following(waiting, null)?.key, "dialog:t3");
  assert.equal(following(waiting, "q6")?.key, "dialog:t3", "round and round");
  assert.equal(following(waiting, "dialog:t3", -1)?.key, "q6");
  assert.equal(following(waiting, "answered meanwhile")?.key, "dialog:t3");
  assert.equal(following([], "q1"), null);
});

test("a question is put off once, and only the latest fifty are remembered", () => {
  assert.deepEqual(withPutOff(["a", "b"], "a"), ["b", "a"]);
  assert.deepEqual(withPutOff("nonsense", "a"), ["a"]);
  const many = Array.from({ length: 60 }, (_, i) => `q${i}`);
  assert.deepEqual(withPutOff(many, "new").length, 50);
  assert.equal(withPutOff(many, "new").at(-1), "new");
});

for (const [ms, said] of /** @type {const} */ ([
  [-5, "0m"],
  [59 * 60_000, "59m"],
  [60 * 60_000, "1h"],
  [47 * 3_600_000, "1d"],
]))
  test(`${ms} ms ago is ${said}`, () => assert.equal(ago(ms), said));

for (const right of [true, false]) {
  test(`the stag comes in from one side, rests in the middle and leaves by the other, going ${right ? "right" : "left"}`, () => {
    const walk = plan(70, 730, 344, right);
    const first = stagAt(walk, 0);
    assert.ok(first && (right ? first.x < 0 : first.x >= 730));
    let rested = 0;
    let tick = 0;
    let before = first;
    for (; ; tick++) {
      const at = stagAt(walk, tick);
      if (at === null) break;
      assert.ok(right ? at.x >= before.x : at.x <= before.x);
      if (at.resting) {
        rested += 1;
        assert.ok(Math.abs(at.x + 37 - 400) <= STRIDE);
      }
      before = at;
    }
    assert.ok(rested > 0);
    const last = stagAt(walk, tick - 1);
    assert.ok(last && (right ? last.x > 720 : last.x + 74 < 80));
  });

  test(`flowers grow only where he has trodden, going ${right ? "right" : "left"}`, () => {
    const walk = plan(70, 730, 344, right);
    assert.ok(walk.patches.length > 40);
    for (const patch of walk.patches) {
      assert.equal(grown(walk, patch, patch.born - 1), -1);
      const at = stagAt(walk, patch.born);
      // One beside the track may spring up a little later, when he has gone on.
      if (at !== null) assert.ok(patch.x >= at.x - 60 && patch.x <= at.x + 134, `${patch.x} with him at ${at.x}`);
    }
  });
}

test("in the end nothing is left, and between two changes the view may sleep", () => {
  const walk = plan(70, 730, 344, true);
  const state = (/** @type {number} */ tick) =>
    JSON.stringify([stagAt(walk, tick), walk.patches.map((patch) => grown(walk, patch, tick))]);
  let tick = 0;
  while (!isOver(walk, tick) && tick < 5000) {
    if (isStill(walk, tick) && isStill(walk, tick + 1)) assert.equal(state(tick), state(tick + 1), `at ${tick}`);
    tick += 1;
  }
  assert.ok(tick < 5000);
  assert.ok(walk.patches.every((patch) => grown(walk, patch, tick) < 0));
});

test("every creature does all four things in a night", () => {
  /** @type {Map<string, Set<string>>} */
  const did = new Map();
  for (let second = 0; second < NIGHT; second++)
    for (const { name, state } of night(second).actors) did.set(name, (did.get(name) ?? new Set()).add(state));
  assert.equal(did.size, 16);
  for (const [name, states] of did) assert.equal(states.size, 4, name);
});

test("the stag is through before the dance begins", () => {
  const walk = plan(70, 730, 344, true);
  let ticks = 0;
  while (stagAt(walk, ticks) !== null) ticks += 1;
  const start = Array.from({ length: NIGHT }, (_, i) => i).find((second) => actAt(second).act === "stag") ?? 0;
  assert.ok(actAt(start).left * 1000 >= ticks * TICK_MS);
});

test("in a narrow scene the festival moves closer, and only who sits on a bough may be out of it", () => {
  for (const half of [400, 330, 220, 180])
    for (let second = 0; second < NIGHT; second += 3)
      for (const { name, x } of night(second, half).actors)
        if (name !== "owl" && name !== "bird")
          assert.ok(Math.abs(x - 400) + DANCER / 2 <= half + 8, `${name} at ${x} with ${half}`);
});
