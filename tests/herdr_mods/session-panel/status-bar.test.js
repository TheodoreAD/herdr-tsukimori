// The status bar's pure parts: what it says of a session, which parts a narrow bar keeps, who is waiting for
// the user, and what it reads to say it.
import assert from "node:assert/strict";
import test from "node:test";
import { hasView } from "../../../config/herdr-app/mods/session-panel/core/layout-tree.js";
import { nextWaiting, waitingAgents } from "../../../config/herdr-app/mods/session-panel/core/need-you.js";
import {
  barWidth,
  DROP_ORDER,
  fitBar,
  programLimits,
  savedStanding,
  withModel,
} from "../../../config/herdr-app/mods/session-panel/core/status-bar.js";
import { createPanelService } from "../../../config/herdr-app/mods/session-panel/flows/service.js";
import { answer, createFakeHost, HOME } from "./support/fake-host.js";

for (const { name, said, expected } of [
  { name: "nothing saved says nothing", said: {}, expected: {} },
  {
    name: "a whole input",
    said: {
      model: { id: "claude-opus-5-6[1m]" },
      effort: { level: "high" },
      fast_mode: true,
      context_window: { total_input_tokens: 120_000, used_percentage: 12 },
      prompt_cache: { expires_at: 500 },
    },
    expected: { model: "opus-5-6", effort: "high", fast: true, context: 120_000, context_used: 12, cache_expires: 500 },
  },
  {
    name: "an empty context and no cache are left out",
    said: { model: { id: "claude-haiku-5-5-20261001" }, context_window: { total_input_tokens: 0 }, prompt_cache: {} },
    expected: { model: "haiku-5-5" },
  },
]) {
  test(`what a saved input says: ${name}`, () => assert.deepEqual(savedStanding(said), expected));
}

for (const { name, standing, runsOn, expected } of [
  { name: "nothing is known either way", standing: {}, runsOn: undefined, expected: {} },
  {
    name: "herdr-sessions names the model where no input did",
    standing: { branch: "x" },
    runsOn: { model: "claude-sonnet-5-6", effort: "low" },
    expected: { branch: "x", model: "sonnet-5-6", effort: "low" },
  },
  { name: "a saved model wins", standing: { model: "opus" }, runsOn: { model: "haiku" }, expected: { model: "opus" } },
]) {
  test(`the model: ${name}`, () => assert.deepEqual(withModel(standing, runsOn), expected));
}

test("the limits are a list of programs, without a window that has reset", () => {
  const newest = {
    rate_limits: {
      five_hour: { used_percentage: 40, resets_at: 100 },
      seven_day: { used_percentage: 90.4, resets_at: 9000 },
    },
  };

  assert.deepEqual(
    programLimits(newest, 200).map((p) => [p.key, p.windows]),
    [["claude", [{ name: "seven_day", used: 90, resets: 9000 }]]],
  );
  assert.deepEqual(programLimits(null, 200), []);
});

const FULL = {
  branch: "feature/a-branch-name-that-goes-on-and-on",
  changes: [2, 3, 3],
  tools: ["3.14", "24.2.0"],
  model: "opus-5-6",
  effort: "high",
  context: "120k",
  cache: "4m",
  need: "3 need you",
  limits: [["2h05m", "3d4h"]],
};

test("parts leave a narrowing bar in one order, and what stays fits", () => {
  /** @type {string[]} */
  const gone = [];
  for (let width = 1200; width >= 0; width -= 5) {
    const shown = fitBar(width, FULL);
    for (const part of DROP_ORDER) if (!shown[part] && !gone.includes(part)) gone.push(part);
    if (DROP_ORDER.some((part) => shown[part])) assert.ok(barWidth(FULL, shown) <= width, `at ${width}`);
  }
  assert.deepEqual(gone, ["tools", "cache", "resets", "effort", "changes", "context", "model", "limits", "need"]);
});

for (const { width, left } of [
  { width: 1200, left: [] },
  { width: 700, left: ["tools", "cache"] },
  { width: 500, left: ["tools", "cache", "resets", "effort", "changes"] },
]) {
  test(`at ${width} px the bar leaves out ${left.join(", ") || "nothing"}`, () => {
    const shown = fitBar(width, FULL);
    assert.deepEqual(
      DROP_ORDER.filter((part) => !shown[part]),
      left,
    );
  });
}

const agent = (/** @type {string} */ address, status = "idle") => ({ address, status });

for (const { name, agents, questions, order, expected } of [
  { name: "nobody waits", agents: [agent("t1")], questions: [], order: null, expected: [] },
  {
    name: "a blocked agent with a question waits once",
    agents: [agent("t1", "blocked"), agent("t2")],
    questions: [{ address: "t1" }, { address: "t2" }, { address: "t2" }],
    order: null,
    expected: ["t1", "t2"],
  },
  {
    name: "a question of an ended session has nowhere to go",
    agents: [agent("t1")],
    questions: [{ address: null }, { address: "t9" }],
    order: null,
    expected: [],
  },
  {
    name: "the sidebar's order, and after it those it does not name",
    agents: [agent("t1", "blocked"), agent("t2", "blocked"), agent("t3", "blocked")],
    questions: null,
    order: ["t3", "t1"],
    expected: ["t3", "t1", "t2"],
  },
]) {
  test(`who waits: ${name}`, () => {
    assert.deepEqual(
      waitingAgents(agents, questions, order).map((a) => a.address),
      expected,
    );
  });
}

for (const { name, focused, last, expected } of [
  { name: "the first, from elsewhere", focused: "t9", last: null, expected: "a" },
  { name: "the one after the session in front", focused: "a", last: "c", expected: "b" },
  { name: "round to the first", focused: "c", last: null, expected: "a" },
  { name: "after the last gone to, once elsewhere", focused: "t9", last: "b", expected: "c" },
]) {
  test(`a press goes to ${name}`, () => {
    assert.equal(nextWaiting([agent("a"), agent("b"), agent("c")], focused, last)?.address, expected);
  });
}

test("a hidden block does not count as a place for the status view", () => {
  const block = { content: { mod: "session-panel", props: { view: "status" } } };

  assert.equal(hasView({ children: [{ children: [block] }] }, "session-panel", "status"), true);
  assert.equal(hasView({ children: [{ hidden: true, children: [block] }] }, "session-panel", "status"), false);
  assert.equal(hasView({ children: [{ content: { mod: "session-panel" } }] }, "session-panel", "status"), false);
});

// ---- what is read

const TRANSCRIPT = `${HOME}/.claude/projects/w/s1.jsonl`;

function machine() {
  return createFakeHost({
    files: {
      [TRANSCRIPT]: "never to be read\n",
      [`${HOME}/.claude/sessions/50.json`]: JSON.stringify({ pid: 50, sessionId: "s1", cwd: "/start" }),
      [`${HOME}/.cache/claude-status/s1.json`]: JSON.stringify({ cwd: "/work", model: { id: "claude-opus-5-6" } }),
    },
    parents: new Map([[50, 7]]),
    run: (command, args) => (command === "git" ? answer(`# branch.head on-${args[3]}\n`) : undefined),
  });
}

test("the bar reads the session's saved input and git, and never the transcript", async () => {
  const fake = machine();
  const service = createPanelService(fake.host);

  const status = await service.status({ pid: 7, claude: true, folder: "/elsewhere" });

  assert.deepEqual("standing" in status && status.standing, {
    model: "opus-5-6",
    branch: "on-/work",
    ahead: 0,
    behind: 0,
    dirty: 0,
    added: 0,
    removed: 0,
  });
  assert.deepEqual(
    fake.reads.filter((what) => what.includes("projects") || what.includes(".jsonl")),
    [],
  );
});

test("without Claude Code in the terminal no session is looked for, and git answers for its folder", async () => {
  const fake = machine();
  let listed = 0;
  fake.host.processTable = async () => {
    listed += 1;
    return { parents: new Map(), attached: new Map(), bootMs: 0 };
  };

  const status = await createPanelService(fake.host).status({ pid: 7, claude: false, folder: "/plain" });

  assert.equal("standing" in status && status.standing.branch, "on-/plain");
  assert.equal(listed, 0);
});

test("the bar reads the project's toolchains once for some minutes, however often it is asked", async () => {
  const fake = createFakeHost({
    files: { "/work/.venv/pyvenv.cfg": "home = /x\nversion_info = 3.14.1\n", "/work/package.json": "{}" },
    run: (command) => (command === "node" ? answer("v24.2.0\n") : command === "git" ? answer("") : undefined),
  });
  const service = createPanelService(fake.host);

  const first = await service.status({ claude: false, folder: "/work" });
  const second = await service.status({ claude: false, folder: "/work/" });

  for (const status of [first, second]) {
    assert.ok("standing" in status);
    assert.deepEqual([status.standing.python, status.standing.node], ["3.14", "24.2.0"]);
  }
  assert.equal(fake.runs.filter(([command]) => command === "node").length, 1);
});

test("two who ask at once share one look at the processes and one run of git per folder", async () => {
  const fake = machine();
  const service = createPanelService(fake.host);
  let listed = 0;
  const table = fake.host.processTable;
  fake.host.processTable = () => {
    listed += 1;
    return table();
  };

  await Promise.all([
    service.status({ pid: 7, claude: true, folder: null }),
    service.status({ pid: 7, claude: true, folder: null }),
    service.status({ claude: false, folder: "/work/" }),
  ]);

  assert.equal(listed, 1);
  assert.equal(fake.runs.filter(([command]) => command === "git").length, 1);
});
