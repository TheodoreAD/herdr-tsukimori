// What the goldens cannot say: which folder is followed, which program is started and how often, what the
// panel says when something is missing, and what Start sends and to whom.
import assert from "node:assert/strict";
import test from "node:test";
import { shownPlace } from "../../../config/herdr-app/mods/plans-panel/core/place.js";
import { hcFailure, startTarget } from "../../../config/herdr-app/mods/plans-panel/core/start.js";
import { createPlansService } from "../../../config/herdr-app/mods/plans-panel/flows/service.js";
import { startPlan } from "../../../config/herdr-app/mods/plans-panel/flows/start.js";
import { answer, createFakeHost, PLANS_PY } from "./support/fake-host.js";

// ---- the folder

/**
 * @param {string} id
 * @param {{ active?: boolean, machine?: string | null, tabs?: string[] }} [options]
 */
const space = (id, { active = false, machine = null, tabs = [`${id}-1`] } = {}) => ({
  id,
  folder: `/made/${id}`,
  machine,
  active,
  tabs: tabs.map((tab) => ({ id: tab })),
});

test("the folder is the live one of the shown space's first terminal, whichever tab is in focus", () => {
  const spaces = [space("a"), space("b", { active: true, tabs: ["b-1", "b-2"] })];
  const panes = [
    { tab: "a-1", cwd: "/work/a" },
    { tab: "b-1", cwd: null }, // a mod's pane, which has no folder
    { tab: "b-1", cwd: "/work/b" },
    { tab: "b-2", cwd: "/elsewhere" },
  ];
  assert.deepEqual(shownPlace(spaces, panes), { space: "b", machine: null, folder: "/work/b" });
});

test("a space with no terminal is where it was made, one on another machine says so, and no space is none", () => {
  assert.deepEqual(shownPlace([space("a", { active: true, machine: "box" })], []), { space: "a", machine: "box", folder: "/made/a" });
  assert.equal(shownPlace([space("a")], []), null);
});

// ---- plans.py

test("a missing skill and a missing Python are each named", async () => {
  const bare = createPlansService(createFakeHost().host);
  assert.deepEqual(await bare.plans({ cwd: "/x" }), { message: "plan-conveyor is not installed" });
  const noPython = createPlansService(createFakeHost({ files: { [PLANS_PY]: "" } }).host);
  assert.match((await noPython.plans({ cwd: "/x" })).message ?? "", /python3 is not installed/u);
});

for (const { platform, works, tried } of [
  { platform: "linux", works: "python", tried: ["python3", "python"] },
  { platform: "win32", works: "py", tried: ["python", "py"] },
]) {
  test(`on ${platform} plans.py runs with ${tried.join(", then ")}`, async () => {
    const fake = createFakeHost({
      platform,
      files: { [PLANS_PY]: "" },
      run: (command) => (command === works ? answer("[]") : answer("", 9009)),
    });
    const { data } = await createPlansService(fake.host).plans({ cwd: "/work/app" });
    assert.deepEqual(data?.plans, []);
    assert.deepEqual(
      fake.runs.slice(0, 2).map(([command]) => command),
      tried,
    );
  });
}

test("the retired plans are read out of history once a minute, the open ones each time", async () => {
  const fake = createFakeHost({ files: { [PLANS_PY]: "" }, run: () => answer("[]") });
  const service = createPlansService(fake.host);
  const asked = (/** @type {string} */ what) => fake.runs.filter((run) => run.includes(what)).length;
  await service.plans({ cwd: "/work/app" });
  await service.plans({ cwd: "/work/app" });
  assert.deepEqual([asked("list"), asked("archive")], [2, 1]);
  await service.plans({ cwd: "/work/other" });
  assert.equal(asked("archive"), 2, "another folder has its own");
  fake.clock.now += 60_000;
  await service.plans({ cwd: "/work/app" });
  assert.equal(asked("archive"), 3);
});

// ---- Start

const agent = (/** @type {string} */ address, status = "idle") => ({ address, status, title: null, app: "claude" });
const PLAN = { path: "/work/app/plans/a.md", title: "Add a retry" };

test("Start goes to the agent in focus, else the one selected last, else the one an agent block shows", () => {
  const agents = [agent("t1"), agent("t2"), agent("t3")];
  const focus = { terminal: "t1", agent: "t3" };
  assert.equal(startTarget(agents, focus, "t2")?.address, "t1");
  assert.equal(startTarget(agents, { ...focus, terminal: "shell" }, "t2")?.address, "t2");
  assert.equal(startTarget(agents, { ...focus, terminal: null }, null)?.address, "t3");
  assert.equal(startTarget(agents, null, null), null);
});

test("Start sends one line that names the plan and the skill's guide", async () => {
  const fake = createFakeHost({ run: () => answer("") });
  assert.deepEqual(await startPlan(fake.host, agent("t1"), PLAN), {
    title: "Plan started",
    body: "Add a retry: sent to claude",
    level: "success",
  });
  const [command, verb, address, line, ...rest] = fake.runs[0] ?? [];
  assert.deepEqual([command, verb, address, rest], ["hc", "send", "t1", []]);
  assert.match(line ?? "", /^Start the plan \/work\/app\/plans\/a\.md\. .*plans\.py guide clarify/u);
  assert.ok(!line?.includes("\n"));
});

for (const { name, to, says } of [
  { name: "no agent", to: null, says: /Select an agent pane/u },
  { name: "an agent on another machine", to: agent("box:t1"), says: /on this computer/u },
  { name: "an agent at work", to: agent("t1", "working"), says: /is working/u },
  { name: "a blocked agent", to: agent("t1", "blocked"), says: /is blocked/u },
]) {
  test(`Start types nothing for ${name}, and says why`, async () => {
    const fake = createFakeHost({ run: () => answer("") });
    const notice = await startPlan(fake.host, to, PLAN);
    assert.equal(notice.level, "warning");
    assert.match(notice.body, says);
    assert.deepEqual(fake.runs, []);
  });
}

test("what hc says of a send that failed reaches the person, and so does an hc that cannot start", async () => {
  const refused = createFakeHost({ run: () => answer("", 1, 'log line\n{"error":{"message":"a draft is open"}}\n') });
  assert.equal((await startPlan(refused.host, agent("t1"), PLAN)).body, "a draft is open");
  assert.match((await startPlan(createFakeHost().host, agent("t1"), PLAN)).body, /^hc: cannot start/u);
  assert.equal(hcFailure(answer("plain words", 1)), "plain words");
  assert.equal(hcFailure(answer("", 3)), "exit code 3");
});
