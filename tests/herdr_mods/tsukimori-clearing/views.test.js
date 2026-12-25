// The scene and its gate as the window has them: what is drawn, what a click does, and that nothing runs
// while nobody can see it.
import assert from "node:assert/strict";
import test from "node:test";
import { agent, createFakeHost, space } from "./support/fake-host.js";
import { byId, called, createClearingCx, fire, idsOf, loadMod, textOf } from "./support/view-world.js";

const MODE = "tsukimori-clearing.mode";
const HOUSE = {
  agents: [agent("t1", "a"), agent("t2", "b", { status: "blocked" }), agent("t3", "b", { status: "idle" })],
  spaces: [space("a", "river"), space("b", "atlas")],
  terminals: [{ address: "t2", parent: "t1" }],
};

/**
 * @param {import("node:test").TestContext} t
 * @param {Parameters<typeof createFakeHost>[0]} [facts]
 */
async function open(t, facts = HOUSE) {
  const fake = createFakeHost(facts);
  const Mod = await loadMod(t, fake);
  const world = createClearingCx();
  const view = new Mod();
  view.init(undefined, world.cx);
  const draw = () => view.render(world.cx).node;
  const ids = () => idsOf(draw());
  /** @param {string} id @param {unknown} [event] */
  const click = (id, event = { click_count: 1 }) => fire(byId(draw(), id), "on_click", event, world.cx);
  const command = async (/** @type {string} */ name) => {
    fake.world.now += 1000;
    fake.command(name);
    await world.settle();
  };
  return { ...world, ...fake, draw, ids, click, command };
}

test("the gate draws nothing, and its command swaps the sidebar and the terminals for the scene, and back", async (t) => {
  const { command, ids, showing } = await open(t, { ...HOUSE, props: { gate: true } });
  assert.deepEqual(ids(), ["clearing-gate"]);
  await command("toggle");
  assert.deepEqual(showing(), ["clearing"]);
  await command("toggle");
  assert.deepEqual(showing(), ["sidebar", "main"]);
});

test("a sidebar that was closed before stays closed", async (t) => {
  const { command, showing, world } = await open(t, { ...HOUSE, props: { gate: true } });
  world.blocks[0] = { id: "sidebar", hidden: true };
  await command("toggle");
  await command("toggle");
  assert.deepEqual(showing(), ["main"]);
});

test("a command that both copies hear is done once", async (t) => {
  const fake = createFakeHost(HOUSE);
  const Mod = await loadMod(t, fake);
  const world = createClearingCx();
  for (let copy = 0; copy < 2; copy++) new Mod().init(undefined, world.cx);
  fake.command("toggle");
  await world.settle();
  assert.deepEqual(fake.showing(), ["clearing"]);
});

test("each session is drawn with its name, the one that needs you with a lantern, and lights lead to a started one", async (t) => {
  const { draw, ids } = await open(t);
  const all = ids();
  for (const address of ["t1", "t2", "t3"]) assert.ok(all.includes(`spirit-${address}`), address);
  assert.equal(textOf(/** @type {never} */ (byId(draw(), "name-t1"))), "agent t1");
  assert.deepEqual(
    all.filter((id) => id.startsWith("lamp-") && !id.endsWith("-picture")),
    ["lamp-t2"],
  );
  assert.ok(all.some((id) => id.startsWith("path-t2-")));
  assert.ok(!all.some((id) => id.startsWith("path-t3-")));
  assert.match(byId(draw(), "touch-t2")?.tooltip ?? "", /needs you\nIn atlas, started by agent t1/u);
});

test("a subagent is a light over its session, and says whose it is", async (t) => {
  const { draw, world } = await open(t);
  const one = { id: "agent-moth", name: "Read", model: "claude-sonnet-5-6", effort: null };
  world.shared.set("tsukimori.subagents", { t1: [one] });
  assert.equal(byId(draw(), "helper-t1-agent-moth")?.tooltip, "Read, a subagent of agent t1");
  assert.equal(called(byId(draw(), "helper-t1-agent-moth-picture"), "frames").length, 2);
});

test("the bar says how many found no room and who they are, and nothing when all have a place", async (t) => {
  const { draw, ids, world } = await open(t);
  assert.ok(!ids().includes("no-room"));
  world.agents = Array.from({ length: 150 }, (_, i) => agent(`c${i}`, "a", { status: "idle" }));
  const drawn = ids().filter((id) => /^spirit-c\d+$/u.test(id)).length;
  assert.equal(textOf(/** @type {never} */ (byId(draw(), "no-room"))), `${150 - drawn} not shown`);
  assert.match(byId(draw(), "no-room")?.tooltip ?? "", /\nagent c149(?:\n|$)/u);
});

test("a click selects the session and keeps the scene, a double click goes to its terminal", async (t) => {
  const { click, command, showing, world } = await open(t);
  await command("clearing");
  world.ran.length = 0;
  click("touch-t3");
  assert.deepEqual(world.ran, [
    ["space.select", { id: "b" }],
    ["tab.select", { id: "tab-t3" }],
    ["pane.focus", { pane: "pane-t3" }],
  ]);
  assert.deepEqual(showing(), ["clearing"]);
  click("touch-t3", { click_count: 2 });
  assert.deepEqual(showing(), ["sidebar", "main"]);
  assert.deepEqual(world.ran.at(-1), ["pane.focus", { pane: "pane-t3" }]);
});

test("the festival shows all sixteen creatures and none of the sessions", async (t) => {
  const { command, ids, world } = await open(t);
  await command("festival");
  assert.equal(world.shared.get(MODE), "festival");
  const all = ids();
  assert.equal(all.filter((id) => id.startsWith("actor-") && !id.endsWith("-picture")).length, 16);
  assert.ok(!all.some((id) => id.startsWith("spirit-")));
});

test("the stag walks when an agent finishes, and not for one that was done before", async (t) => {
  const { command, ids, second, pass, world } = await open(t, { ...HOUSE, agents: [agent("t1", "a", { status: "done" })] });
  await command("clearing");
  second();
  second();
  assert.ok(!ids().includes("stag"));
  world.agents = [...world.agents, agent("t2", "b", { status: "done" })];
  second();
  assert.deepEqual(pass(), [150]);
  assert.ok(ids().includes("stag"));
});

test("a call for the stag opens the scene and he comes", async (t) => {
  const { command, ids, second, showing } = await open(t);
  await command("stag");
  assert.deepEqual(showing(), ["clearing"]);
  second();
  assert.ok(ids().includes("stag"));
});

test("minimized or hidden, the festival stands still and the stag only looks now and then", async (t) => {
  const { click, command, notified, pass, second, world } = await open(t);
  await command("festival");
  click("moon");
  world.visible = false;
  pass();
  const before = notified();
  second();
  second();
  assert.deepEqual(pass(), [2000]);
  assert.equal(notified(), before);
});

test("a change of the scene clears the meadow", async (t) => {
  const { click, command, ids, pass, second } = await open(t);
  await command("clearing");
  second();
  click("moon");
  for (let i = 0; i < 60; i++) pass();
  assert.ok(ids().some((id) => id.startsWith("patch-")));
  click("mode-festival");
  second();
  assert.ok(!ids().some((id) => id.startsWith("patch-")));
});
