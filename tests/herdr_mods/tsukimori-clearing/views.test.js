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
  assert.match(byId(draw(), "no-room")?.tooltip ?? "", /\nagent c149, in river(?:\n|$)/u);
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

const NO_MODIFIERS = { shift: false, control: false, alt: false, platform: false, function: false };
const QUESTIONS = [
  { address: "t3", id: "q3", title: "Who sees it?", text: "Everybody, or the sender?", blocks: "the inbox", at: 900 },
  { address: "t1", id: "q1", title: null, text: "Which of the three?", blocks: null, at: 100 },
];

/** The scene open, with two questions and no dialog. @param {import("node:test").TestContext} t */
async function asked(t) {
  const scene = await open(t, {
    ...HOUSE,
    agents: [agent("t1", "a", { status: "idle" }), agent("t2", "b"), agent("t3", "b", { status: "done" })],
  });
  scene.world.shared.set("tsukimori.questions", QUESTIONS);
  await scene.command("clearing");
  scene.world.ran.length = 0;
  /** @param {"on_key_down" | "on_key_up"} way @param {string} key @param {Record<string, unknown>} [more] */
  const send = (way, key, more = {}) =>
    fire(byId(scene.draw(), "clearing"), way, { key, keystroke: key, modifiers: NO_MODIFIERS, ...more }, scene.cx);
  const press = (/** @type {string} */ key) => {
    send("on_key_down", key);
    send("on_key_up", key);
  };
  const sheet = () => (scene.ids().includes("question") ? textOf(/** @type {never} */ (byId(scene.draw(), "question"))) : null);
  const lamps = () => scene.ids().filter((id) => /^lamp-t\d$/u.test(id));
  return { ...scene, send, press, sheet, lamps };
}

test("N goes through what waits, what holds up work first, and Escape puts the sheet away and then the scene", async (t) => {
  const { press, sheet, showing } = await asked(t);
  assert.equal(sheet(), null);
  press("n");
  assert.match(sheet() ?? "", /Who sees it\?.*Everybody, or the sender\?.*Holds up: the inbox/su);
  press("n");
  assert.match(sheet() ?? "", /Which of the three\?/u);
  press("n");
  assert.match(sheet() ?? "", /Who sees it\?/u);
  press("escape");
  assert.equal(sheet(), null);
  assert.deepEqual(showing(), ["clearing"]);
  press("escape");
  assert.deepEqual(showing(), ["sidebar", "main"]);
});

test("Enter goes to the terminal that asks when it is let go, and never while it is held down", async (t) => {
  const { press, send, showing, world } = await asked(t);
  press("enter");
  assert.deepEqual(world.ran, [], "nothing is on the sheet");
  press("n");
  send("on_key_down", "enter");
  assert.deepEqual(world.ran, []);
  send("on_key_down", "enter", { is_held: true });
  send("on_key_up", "enter");
  assert.deepEqual(world.ran, [], "held");
  press("enter");
  assert.deepEqual(showing(), ["sidebar", "main"]);
  assert.deepEqual(world.ran.at(-1), ["pane.focus", { pane: "pane-t3" }]);
});

test("an Enter that went down elsewhere does nothing here", async (t) => {
  const { press, send, world } = await asked(t);
  press("n");
  send("on_key_up", "enter");
  assert.deepEqual(world.ran, []);
});

test("a question put off has no lantern, stays off when the scene opens again, and comes back with a click", async (t) => {
  const { click, command, ids, lamps, press, sheet } = await asked(t);
  assert.deepEqual(lamps().toSorted(), ["lamp-t1", "lamp-t3"]);
  press("n");
  press("l");
  assert.deepEqual(lamps(), ["lamp-t1"]);
  assert.match(sheet() ?? "", /Which of the three\?/u, "on to the next");
  press("l");
  assert.equal(sheet(), null);
  assert.ok(!ids().includes("need-you"));
  await command("toggle");
  await command("toggle");
  assert.deepEqual(lamps(), []);
  click("put-off");
  assert.equal(lamps().length, 2);
});

test("a dialog put off is back when the scene opens again, and so is the next one of the same session", async (t) => {
  const { command, lamps, press, second, sheet, world } = await asked(t);
  world.shared.delete("tsukimori.questions");
  const [idle, working, done] = world.agents;
  assert.ok(idle && working && done);
  const dialog = [idle, { ...working, status: /** @type {const} */ ("blocked") }, done];
  world.agents = dialog;
  press("n");
  assert.match(sheet() ?? "", /only until you open the clearing again/u);
  press("l");
  assert.deepEqual(lamps(), []);
  world.agents = [idle, working, done];
  second();
  lamps();
  world.agents = dialog;
  assert.deepEqual(lamps(), ["lamp-t2"], "another dialog");
  press("n");
  press("l");
  await command("toggle");
  second();
  await command("toggle");
  assert.deepEqual(lamps(), ["lamp-t2"], "opened again");
});

test("the scene takes the keyboard when it opens and again after a click, which gives it to a hidden terminal", async (t) => {
  const { click, keyboard, pass, second } = await asked(t);
  assert.equal(keyboard.taken, 1);
  second();
  assert.equal(keyboard.taken, 1, "not from a palette or a field that is open over it");
  click("touch-t1");
  assert.equal(keyboard.taken, 2);
  pass();
  assert.equal(keyboard.taken, 3, "once Herdr is done");
});

test("back at work the terminal that had the keyboard has it again", async (t) => {
  const { click, world } = await asked(t);
  click("back");
  assert.deepEqual(world.ran.at(-1), ["pane.focus", { pane: "pane-shell" }]);
});

test("a chord is not the scene's", async (t) => {
  const { send, sheet } = await asked(t);
  send("on_key_down", "n", { modifiers: { ...NO_MODIFIERS, control: true } });
  assert.equal(sheet(), null);
});

test("what is safe to close is marked and counted, and a click in the bar shows one after the other", async (t) => {
  const { click, draw, ids, world } = await open(t, {
    agents: [agent("t1", "a", { status: "idle" }), agent("t2", "a", { status: "idle" }), agent("t3", "a", { status: "idle" })],
    spaces: [space("a", "river")],
    terminals: [],
  });
  assert.ok(!ids().includes("safe"), "nothing is known yet");
  world.shared.set("tsukimori.drivers", { t1: { own: true }, t2: { own: true }, t3: { own: true } });
  assert.match(byId(draw(), "touch-t1")?.tooltip ?? "", /Not safe to close: not known whether its work is saved/u);
  world.shared.set("tsukimori.unsaved", { t1: { files: 0, commits: 0 }, t2: { files: 1, commits: 0 }, t3: { files: 0, commits: 0 } });
  assert.equal(textOf(/** @type {never} */ (byId(draw(), "name-t1"))), "✓ agent t1");
  assert.equal(textOf(/** @type {never} */ (byId(draw(), "name-t2"))), "agent t2");
  assert.match(byId(draw(), "touch-t2")?.tooltip ?? "", /Not safe to close: 1 file not committed/u);
  assert.equal(textOf(/** @type {never} */ (byId(draw(), "safe"))), "2 to close  C");
  world.ran.length = 0;
  for (let i = 0; i < 3; i++) click("safe");
  assert.deepEqual(
    world.ran.filter(([name]) => name === "pane.focus").map(([, args]) => args?.pane),
    ["pane-t1", "pane-t3", "pane-t1"],
  );
});

test("in a large window each project has a place with its sign and its light, and it is remembered", async (t) => {
  const { click, command, cx, draw, ids, second, world } = await open(t);
  await command("clearing");
  assert.ok(!ids().includes("campfire"), "rows, until there is room");
  fire(byId(draw(), "clearing"), "on_size_change", { width: 2544, height: 1306 }, cx);
  world.agents = Array.from({ length: 6 }, (_, i) => agent(`t${i}`, "a", { title: "Lighthouse keeper roster" }));
  world.shared.set("tsukimori.questions", [{ address: "t3", id: "q3", title: "Who?", text: "Who?", blocks: null, at: 1 }]);
  second();
  const all = ids();
  assert.ok(all.includes("campfire"));
  assert.deepEqual(all.filter((id) => id.startsWith("sign-")), ["sign-a"]);
  assert.equal(all.filter((id) => /^spirit-t\d$/u.test(id)).length, 6);
  assert.ok(!all.some((id) => id.startsWith("lamp-") || id.startsWith("path-")), "red says it without a lantern");
  assert.equal(textOf(/** @type {never} */ (byId(draw(), "name-t0"))), "Lighthouse keeper roster");
  assert.deepEqual(world.shared.get("tsukimori-clearing.places"), { fire: { project: "river", seen: world.now } });
  world.ran.length = 0;
  click("sign-a");
  click("touch-t2");
  assert.deepEqual(world.ran.slice(0, 2), [["space.select", { id: "a" }], ["space.select", { id: "a" }]]);
  await command("festival");
  assert.ok(!ids().includes("sign-a"));
});

const SAVED = { files: 0, commits: 0 };
const OWN = { own: true };

/** A large window with three that have finished and one at work; `b`'s work is not saved. @param {import("node:test").TestContext} t */
async function finished(t) {
  const scene = await open(t, {
    agents: [
      agent("a", "s", { status: "idle", since: 1000 }),
      agent("b", "s", { status: "done", since: 1000 }),
      agent("c", "s", { status: "done", since: null }),
      agent("d", "s"),
    ],
    spaces: [space("s", "river")],
    terminals: [],
  });
  scene.world.shared.set("tsukimori.unsaved", { a: SAVED, b: { files: 2, commits: 0 }, c: SAVED, d: SAVED });
  scene.world.shared.set("tsukimori.drivers", { a: OWN, b: OWN, c: OWN, d: OWN });
  await scene.command("clearing");
  fire(byId(scene.draw(), "clearing"), "on_size_change", { width: 2544, height: 1306 }, scene.cx);
  scene.world.now += 2 * 3_600_000;
  scene.world.ran.length = 0;
  const closed = () => scene.world.ran.filter(([name]) => name === "pane.close").map(([, args]) => args?.pane);
  const says = (/** @type {string} */ who) => textOf(/** @type {never} */ (byId(scene.draw(), `close-${who}`)));
  const press = (/** @type {string} */ key, more = {}) =>
    fire(byId(scene.draw(), "clearing"), "on_key_down", { key, keystroke: key, modifiers: NO_MODIFIERS, ...more }, scene.cx);
  return { ...scene, closed, says, press };
}

test("who has finished says how long ago, and closes with one press where all is saved", async (t) => {
  const { click, closed, ids, says } = await finished(t);
  assert.equal(says("a"), "2h · close");
  assert.equal(says("b"), "2h · 2 files not committed");
  assert.equal(says("c"), "close", "Herdr did not say since when");
  assert.ok(!ids().includes("close-d"));
  click("close-a");
  assert.deepEqual(closed(), ["pane-a"]);
});

test("a double click closes one session, and not the one that comes under the pointer", async (t) => {
  const { click, closed, world } = await finished(t);
  click("close-a", { click_count: 1 });
  click("close-c", { click_count: 2 });
  click("close-c", { click_count: 1 });
  assert.deepEqual(closed(), ["pane-a"], "too soon after the first");
  world.now += 600;
  click("close-c", { click_count: 1 });
  assert.deepEqual(closed(), ["pane-a", "pane-c"]);
});

test("what changed since it was drawn is looked at again before a session closes", async (t) => {
  const { closed, cx, draw, world } = await finished(t);
  const button = byId(draw(), "close-a");
  world.agents = world.agents.map((one) => (one.address === "a" ? { ...one, status: "working" } : one));
  fire(button, "on_click", { click_count: 1 }, cx);
  assert.deepEqual(closed(), []);
});

test("C shows one after the other, X closes the one shown and shows the next, and neither touches another", async (t) => {
  const { closed, press, says, world } = await finished(t);
  press("x");
  assert.deepEqual(closed(), [], "nothing was shown yet");
  press("c");
  assert.equal(says("a"), "2h · close  X");
  press("x", { is_held: true });
  assert.deepEqual(closed(), [], "held down");
  press("x");
  assert.deepEqual(closed(), ["pane-a"]);
  world.agents = world.agents.filter((one) => one.address !== "a");
  assert.equal(says("c"), "close  X");
  press("x");
  assert.deepEqual(closed(), ["pane-a"], "too soon");
  world.now += 600;
  press("x");
  assert.deepEqual(closed(), ["pane-a", "pane-c"]);
});

test("what another session started says who closes it, has no leaves, and C, X and a press pass it over", async (t) => {
  const { closed, draw, ids, press, says, world } = await finished(t);
  world.shared.set("tsukimori.drivers", {
    a: { own: false, name: "Main", here: true },
    b: { own: false, name: "Main", here: false },
    c: OWN,
    d: OWN,
  });
  assert.equal(says("a"), "2h · Main closes it");
  assert.equal(says("b"), "2h · is being tidied up", "and nothing about its files");
  assert.equal(textOf(/** @type {never} */ (byId(draw(), "safe"))), "1 to close  C");
  assert.ok(!("on_click" in (byId(draw(), "close-a") ?? {})));
  assert.match(byId(draw(), "touch-a")?.tooltip ?? "", /Main closes it\. Nothing for you to do/u);
  assert.ok(ids().includes("close-a"));
  press("c");
  assert.equal(says("c"), "close  X");
  press("x");
  world.now += 600;
  world.agents = world.agents.filter((one) => one.address !== "c");
  press("c");
  press("x");
  assert.deepEqual(closed(), ["pane-c"]);
});

test("a session that got a driver after it was shown is not closed", async (t) => {
  const { closed, press, world } = await finished(t);
  press("c");
  world.shared.set("tsukimori.drivers", { a: { own: false, name: "Main", here: false }, b: OWN, c: OWN, d: OWN });
  press("x");
  assert.deepEqual(closed(), []);
});

test("at a place a session's subagents are small creatures at its feet, and from seven on five and a number", async (t) => {
  const { draw, ids, world } = await finished(t);
  const some = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, name: `Reader ${i}`, model: "claude-haiku-5-5", effort: null }));
  world.shared.set("tsukimori.subagents", { d: some });
  assert.equal(ids().filter((id) => /^helper-d-s\d$/u.test(id)).length, 5);
  assert.equal(textOf(/** @type {never} */ (byId(draw(), "more-d"))), "+3");
  assert.equal(byId(draw(), "helper-d-s0")?.tooltip, "Reader 0, a subagent of agent d");
  assert.equal(called(byId(draw(), "helper-d-s0-picture"), "frames").length, 2);
});
