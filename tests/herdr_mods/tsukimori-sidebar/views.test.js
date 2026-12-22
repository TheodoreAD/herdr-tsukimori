// The views, host.js and main.js together, on Node: the mod's own files, unchanged, loaded beside
// stand-ins for Herdr's modules (support/stubs/), over the fake world of support/fake-host.js, with the
// shared spirit copied in as the deploy does. A test reads the tree the mod drew and calls the handlers it
// registered the way the window would.
//
// What this cannot show is how any of it LOOKS and how it FEELS: that rows line up, that the spirits
// animate, that a drag follows the pointer, that the theme is right. Only the running window shows those;
// AGENTS.md says so, so a green run here is not read as proof of them.
import assert from "node:assert/strict";
import test from "node:test";
import { MOD_NAME } from "../../../config/herdr-app/mods/tsukimori-sidebar/flows/settings-file.js";
import { createFakeHost, ghPr } from "./support/fake-host.js";
import { byId, called, createCx, fire, idsOf, loadMod, textOf } from "./support/view-world.js";

const MOD_JSON = `/home/test/.config/herdr-app/mods/${MOD_NAME}/mod.json`;
const PROGRAM = { key: "claude", name: "Claude Code", icon: null, tint: true, tile: null, color: null, shell: false, agent: true };

/**
 * @param {string} address
 * @param {Record<string, unknown>} [over]
 */
const agent = (address, over = {}) => ({
  address,
  pane: `${address}-pane`,
  space: "api",
  space_name: "api",
  tab: "api-t1",
  tab_name: "backend",
  tab_index: 1,
  status: "working",
  since: null,
  app: null,
  program: PROGRAM,
  title: "",
  pane_name: null,
  seq: 1,
  pinned: false,
  focused: false,
  ...over,
});

/**
 * @param {import("node:test").TestContext} t
 * @param {object} [options]
 * @param {string} [options.view] the layout's `view` prop
 * @param {boolean} [options.checking]
 * @param {(fake: ReturnType<typeof createFakeHost>) => void} [options.seed] what the world holds before the mod starts
 */
async function sidebar(t, { view = "lists", checking = false, seed = () => {} } = {}) {
  const fake = createFakeHost();
  fake.world.props = { view };
  fake.world.checking = checking;
  const api = fake.addSpace("api", { active: true });
  fake.addPane(api, { branch: "feature" });
  fake.addRepo("/work/api", { head: "refs/heads/feature", remotes: ["https://github.com/acme/widget.git"] });
  seed(fake);
  const View = await loadMod(t, fake);
  const world = createCx();
  const part = new View();
  part.init(undefined, world.cx);
  await world.settle();
  const render = () => part.render(world.cx).node;
  /** Lets the sidebar look at the world and start what is due, twice: git first, then what needs git. */
  const tick = async () => {
    for (let round = 0; round < 2; round += 1) {
      for (const timer of world.timers) timer.body(world.cx);
      await world.settle();
      await fake.settle();
    }
  };
  return { fake, world, part, render, tick };
}

// ---- the lists

test("the lists view has the three tabs, and shows the spaces first", async (t) => {
  const { render } = await sidebar(t);
  const tree = render();
  const ids = idsOf(tree);
  assert.ok(["lists-tab-spaces", "lists-tab-agents", "lists-tab-projects"].every((id) => ids.includes(id)));
  assert.ok(ids.includes("space-api"));
  assert.ok(!ids.includes("agents-list"));
});

test("a space row is its name and the branch, and a click shows the space", async (t) => {
  const { render, tick, fake, world } = await sidebar(t);
  await tick();
  const row = byId(render(), "space-api");
  assert.match(textOf(row ?? ""), /api/u);
  fire(row, "on_click", { modifiers: {} }, world.cx);
  assert.deepEqual(fake.ran, [{ name: "space.select", args: { id: "api" } }]);
});

test("a space's name is drawn on the faint wash of its own colour", async (t) => {
  const { render, tick } = await sidebar(t);
  await tick();
  const chip = byId(render(), "space-api")?.kids.find((kid) => typeof kid === "object" && textOf(kid) === "api");
  assert.ok(chip && typeof chip === "object");
  assert.match(String(called(chip, "bg")[0]), /^#[0-9a-f]{6}30$/iu);
});

test("a PR on the branch shows beside the row, and with a modifier held a click opens it", async (t) => {
  const { render, tick, fake, world } = await sidebar(t);
  fake.world.gh = async () => ({ code: 0, stdout: JSON.stringify([ghPr(4, { headRefName: "feature" })]), stderr: "" });
  await tick();
  const row = byId(render(), "space-api");
  const number = byId(row, "pr-number");
  assert.equal(textOf(number ?? ""), "#4");
  let opened = "";
  const cx = { ...world.cx, open_url: (/** @type {string} */ url) => (opened = url), stop_propagation: () => {} };
  fire(number, "on_click", { modifiers: { platform: false, control: false } }, cx);
  assert.equal(opened, "");
  fire(number, "on_click", { modifiers: { platform: false, control: true } }, cx);
  assert.equal(opened, "https://github.com/acme/widget/pull/4");
});

test("with gh missing the list shows one notice and the rows show nothing about it", async (t) => {
  const { render, tick, fake } = await sidebar(t);
  fake.world.gh = async () => {
    throw new Error("spawn gh ENOENT");
  };
  await tick();
  const tree = render();
  assert.match(textOf(byId(tree, "pr-notice") ?? ""), /needs the GitHub CLI/u);
  assert.equal(byId(tree, "pr-number"), undefined);
  assert.equal(byId(tree, "pr-failure-api"), undefined);
});

test("with gh signed out the notice says what to run, and copies it", async (t) => {
  const { render, tick, fake, world } = await sidebar(t);
  fake.world.gh = async () => ({ code: 4, stdout: "", stderr: "gh auth login" });
  await tick();
  const tree = render();
  assert.match(textOf(byId(tree, "pr-notice") ?? ""), /gh auth login/u);
  let copied = "";
  /** @type {((cx: import("../support/view-world.js").Cx) => void)[]} */
  const later = [];
  const timer = { ...world.cx.timer, after: (/** @type {number} */ _ms, /** @type {typeof later[number]} */ body) => later.push(body) };
  const icons = () => JSON.stringify([...(byId(render(), "pr-notice-copy")?.kids ?? [])], (_key, value) => (value instanceof Map ? [...value] : value));
  const before = icons();
  fire(byId(tree, "pr-notice-copy"), "on_click", {}, { ...world.cx, timer, write_to_clipboard: (/** @type {string} */ text) => (copied = text) });
  assert.equal(copied, "gh auth login");
  assert.notEqual(icons(), before, "the button shows that it copied");
  for (const body of later) body(world.cx);
  assert.equal(icons(), before, "and then offers the copy again");
});

test("a worktree hangs from its main space", async (t) => {
  const { render, tick } = await sidebar(t, {
    seed: (fake) => {
      const wt = fake.addSpace("wt");
      fake.addPane(wt);
      fake.addRepo("/work/wt", { top: "/work/wt", common: "/work/api/.git", head: "refs/heads/fix" });
      fake.addRepo("/work/api", { common: "/work/api/.git", head: "refs/heads/feature" });
    },
  });
  await tick();
  const ids = idsOf(render());
  assert.ok(ids.indexOf("space-api") < ids.indexOf("space-wt"));
});

test("a machine whose layout is loading shows Loading, and one that is unavailable says so", async (t) => {
  const { render, tick, fake } = await sidebar(t, {
    seed: (fake) => {
      fake.world.machines = [
        { name: null, layout: "ready" },
        { name: "box", layout: "loading" },
      ];
      fake.world.hc = async () => ({ code: 0, stdout: JSON.stringify({ machines: [{ name: "box", state: "connected" }] }), stderr: "" });
    },
  });
  await tick();
  assert.match(textOf(byId(render(), "loading-box") ?? ""), /Loading/u);
  fake.world.machines = [
    { name: null, layout: "ready" },
    { name: "box", layout: "unavailable" },
  ];
  assert.match(textOf(byId(render(), "unavailable-box") ?? ""), /Unavailable/u);
});

test("a rebuilt machine offers Connect, and it runs the repair", async (t) => {
  const { render, tick, fake, world } = await sidebar(t, {
    seed: (fake) => {
      fake.world.machines = [
        { name: null, layout: "ready" },
        { name: "box", layout: "unavailable" },
      ];
      fake.world.hc = async (args) =>
        args[1] === "ls"
          ? {
              code: 0,
              stdout: JSON.stringify({ machines: [{ name: "box", state: "unreachable", why: 'a different core answers there ("x")', target: "me@box" }] }),
              stderr: "",
            }
          : { code: 0, stdout: "", stderr: "" };
    },
  });
  await tick();
  const connect = byId(render(), "reconnect-box");
  assert.match(textOf(connect ?? ""), /rebuilt/u);
  fire(connect, "on_click", {}, world.cx);
  await world.settle();
  await fake.settle();
  assert.deepEqual(fake.hcCalls.filter((args) => args[1] !== "ls").map((args) => args[1]), ["rm", "add"]);
});

test("a press on a main space and a release on another moves the group in Herdr's order", async (t) => {
  const { render, tick, fake, world } = await sidebar(t, {
    seed: (fake) => {
      const second = fake.addSpace("second");
      fake.addPane(second);
      fake.addRepo("/work/second", { head: "refs/heads/main" });
    },
  });
  await tick();
  const tree = render();
  fire(byId(tree, "space-second"), "on_mouse_down:left", {}, world.cx);
  fire(byId(tree, "space-api"), "on_mouse_up:left", {}, world.cx);
  assert.deepEqual(fake.ran, [{ name: "space.move", args: { id: "second", index: 1 } }]);
});

test("the spaces tab shows each space's tabs and agents beneath it, with the spirit as the agent's mark", async (t) => {
  const { render, tick } = await sidebar(t, {
    seed: (fake) => {
      fake.world.agents = [agent("t1")];
    },
  });
  await tick();
  const ids = idsOf(render());
  assert.ok(ids.includes("agent-t1"));
  const mark = byId(render(), "agent-t1")?.kids[0];
  assert.ok(typeof mark === "object" && mark.calls.has("frames"), "the mark is the spirit: its frames cycle natively");
});

test("a session another one started has one row, in its own space, and its starter counts it", async (t) => {
  const { render, tick, world } = await sidebar(t, {
    seed: (fake) => {
      fake.addPane(fake.addSpace("second"));
      fake.world.agents = [agent("t1"), agent("t2", { space: "second", space_name: "second", tab: "second-t1", pane: "p2" })];
      fake.world.terminals = [
        { address: "t2", parent: "t1", state: "live", status: "working" },
        { address: "t3", parent: "t1", state: "live", status: "working", name: "helper" },
      ];
    },
  });
  await tick();
  const ids = idsOf(render());
  assert.ok(ids.indexOf("group-second") < ids.indexOf("agent-t2"), "beneath the space it works in");
  assert.equal(ids.includes("sub-t2"), false);
  assert.ok(ids.includes("sub-t3"), "a sub-agent without a tab has no other place");
  assert.equal(textOf(byId(render(), "started-t1") ?? ""), "+2");
  fire(byId(render(), "lists-tab-agents"), "on_click", {}, world.cx);
  assert.ok(idsOf(render()).includes("sub-t2"), "the agents tab shows who started whom");
});

test("a pinned agent shows its pin in place of the time, beside its logo", async (t) => {
  const { render, tick } = await sidebar(t, {
    seed: (fake) => {
      fake.world.agents = [agent("t1", { pinned: true })];
    },
  });
  await tick();
  const ids = idsOf(render());
  assert.ok(ids.includes("pin-t1") && ids.includes("logo-t1"));
});

test("the agents tab lists them under their priority, and a click shows the agent", async (t) => {
  const { render, tick, fake, world } = await sidebar(t, {
    seed: (fake) => {
      fake.world.agents = [agent("t1", { status: "blocked" }), agent("t2", { status: "working", tab: "api-t2", pane: "p2" })];
    },
  });
  await tick();
  fire(byId(render(), "lists-tab-agents"), "on_click", {}, world.cx);
  const tree = render();
  const ids = idsOf(tree);
  assert.ok(ids.indexOf("heading-sec-4") < ids.indexOf("agent-t1") && ids.indexOf("agent-t1") < ids.indexOf("heading-sec-2"));
  fire(byId(tree, "agent-t1"), "on_click", {}, world.cx);
  assert.deepEqual(fake.ran, [
    { name: "space.select", args: { id: "api" } },
    { name: "tab.select", args: { id: "api-t1" } },
    { name: "pane.focus", args: { pane: "t1-pane" } },
  ]);
});

test("pinning an agent asks Herdr, and the last tab chosen is remembered", async (t) => {
  const { render, tick, fake, world } = await sidebar(t, {
    seed: (fake) => {
      fake.world.agents = [agent("t1")];
    },
  });
  await tick();
  fire(byId(render(), "lists-tab-agents"), "on_click", {}, world.cx);
  assert.equal(byId(render(), "pin-t1"), undefined, "the pin is offered only under the pointer");
  fire(byId(render(), "agent-t1"), "on_hover", true, world.cx);
  assert.equal(byId(render(), "logo-t1"), undefined, "in the logo's place");
  fire(byId(render(), "pin-t1"), "on_click", {}, world.cx);
  assert.deepEqual(fake.ran, [{ name: "terminal.pin", args: { terminal: "t1", pinned: true } }]);
  assert.equal(fake.world.storage.get("lists-tab"), "agents");
});

test("what the agents list is called follows the setting: the tab's name, or the terminal's title", async (t) => {
  const { render, tick, world } = await sidebar(t, {
    seed: (fake) => {
      fake.world.agents = [agent("t1", { title: "✦ Fixing the login" })];
      fake.world.files.set(MOD_JSON, JSON.stringify({ settings: { agentName: "title" } }));
    },
  });
  await tick();
  fire(byId(render(), "lists-tab-agents"), "on_click", {}, world.cx);
  assert.match(textOf(byId(render(), "agent-t1") ?? ""), /Fixing the login/u);
});

test("next-agent follows the order the list draws, once per change", async (t) => {
  const { render, tick, fake } = await sidebar(t, {
    seed: (fake) => {
      fake.world.agents = [agent("t1"), agent("t2", { pane: "p2" })];
    },
  });
  await tick();
  render();
  render();
  assert.deepEqual(fake.orders, [["t1", "t2"]]);
});

// ---- projects

test("a project added in the Projects tab becomes a heading in the list, and the space can be dropped on it", async (t) => {
  const { render, tick, fake, world, part } = await sidebar(t);
  await tick();
  fire(byId(render(), "lists-tab-projects"), "on_click", {}, world.cx);
  const panel = /** @type {{ part: { projects: { adding: { type: (text: string) => void } } } }} */ (/** @type {unknown} */ (part)).part.projects;
  panel.adding.type("Work");
  fire(byId(render(), "project-add-button"), "on_click", {}, world.cx);
  const stored = /** @type {{ projects: { id: string, name: string }[] }} */ (fake.world.shared.get("tsukimori-sidebar.projects"));
  assert.deepEqual(stored.projects.map((project) => project.name), ["Work"]);
  fire(byId(render(), "lists-tab-spaces"), "on_click", {}, world.cx);
  const tree = render();
  const project = stored.projects[0]?.id ?? "";
  assert.ok(idsOf(tree).includes(`project-${project}`));
  fire(byId(tree, "space-api"), "on_mouse_down:left", {}, world.cx);
  fire(byId(tree, `project-${project}`), "on_mouse_up:left", {}, world.cx);
  const after = /** @type {{ assigned: { space: string, project: string }[] }} */ (fake.world.shared.get("tsukimori-sidebar.projects"));
  assert.deepEqual(after.assigned.map((entry) => [entry.space, entry.project]), [["api", project]]);
});

test("a project name already taken is refused with the reason", async (t) => {
  const { render, world, part } = await sidebar(t);
  fire(byId(render(), "lists-tab-projects"), "on_click", {}, world.cx);
  const panel = /** @type {{ part: { projects: { adding: { type: (text: string) => void } } } }} */ (/** @type {unknown} */ (part)).part.projects;
  panel.adding.type("main");
  fire(byId(render(), "project-add-button"), "on_click", {}, world.cx);
  assert.match(textOf(render()), /That project exists/u);
});

// ---- the other parts

test("the footer has Settings and Add machine, and a dot while an update waits", async (t) => {
  const { render, fake, world } = await sidebar(t, { view: "footer" });
  const tree = render();
  assert.equal(byId(tree, "update-dot"), undefined);
  fire(byId(tree, "settings"), "on_click", {}, world.cx);
  fire(byId(tree, "machine"), "on_click", {}, world.cx);
  assert.deepEqual(fake.ran, [
    { name: "app.settings", args: undefined },
    { name: "mod.open", args: { name: "machine-add" } },
  ]);
  fake.world.updateReady = true;
  assert.ok(byId(render(), "update-dot"));
});

test("the panel toggle hides the panel on a click and on its command, and says which it will do", async (t) => {
  const { render, fake, world } = await sidebar(t, {
    view: "panel-toggle",
    seed: (fake) => {
      fake.world.layout = { id: "root", children: [{ id: "panel", hidden: false }] };
      fake.world.props = { view: "panel-toggle", target: "panel" };
    },
  });
  assert.equal(byId(render(), "panel-toggle")?.tooltip, "Hide sidebar");
  fire(byId(render(), "panel-toggle"), "on_click", {}, world.cx);
  fake.sendCommand("toggle-panel");
  await world.settle();
  assert.deepEqual(fake.ran, [
    { name: "layout.toggle", args: { id: "panel" } },
    { name: "layout.toggle", args: { id: "panel" } },
  ]);
  fake.world.layout = { id: "root", children: [{ id: "panel", hidden: true }] };
  assert.equal(byId(render(), "panel-toggle")?.tooltip, "Show sidebar");
});

test("the spaces view and the agents view draw one list each", async (t) => {
  const spaces = await sidebar(t, { view: "spaces" });
  assert.ok(idsOf(spaces.render()).includes("space-api"));
  assert.ok(!idsOf(spaces.render()).includes("lists-tab-spaces"));
  const agents = await sidebar(t, { view: "agents" });
  assert.ok(idsOf(agents.render()).includes("agents-list"));
});

test("a check starts nothing: no timer, no file read, no command", async (t) => {
  const { world, fake } = await sidebar(t, { checking: true });
  assert.equal(world.timers.length, 0);
  assert.deepEqual(fake.execs, []);
});

test("a shake of the seed spirit puffs every spirit away and brings them back, top first; at rest nothing is added", async (t) => {
  const { fake, world, render } = await sidebar(t, {
    view: "agents",
    seed: (f) => {
      f.world.agents = [agent("t1"), agent("t2", { tab: "api-t2", tab_name: "tests" })];
      f.world.shared.set("tsukimori.spirit-salt", "one");
    },
  });
  /** @type {((cx: typeof world.cx) => void)[]} */
  const due = [];
  world.cx.timer.after = (_ms, body) => due.push(body);
  const puffs = () => idsOf(render()).filter((id) => id.startsWith("puff-spirit-"));
  const opacity = (/** @type {string} */ id) => called(byId(render(), id), "opacity")[0];
  const delay = (/** @type {string} */ id) => /** @type {{ delay: number }} */ (called(byId(render(), id), "transition")[1]).delay;

  assert.deepEqual(puffs(), []);
  fake.world.shared.set("tsukimori.spirit-salt", "two");
  assert.equal(puffs().length, 2);
  assert.equal(opacity(puffs()[0] ?? ""), 0);
  due.shift()?.(world.cx);
  assert.equal(opacity(puffs()[0] ?? ""), 1);
  assert.ok(delay(puffs()[1] ?? "") > delay(puffs()[0] ?? ""));
  due.shift()?.(world.cx);
  assert.deepEqual(puffs(), []);
  assert.equal(due.length, 0, "one shake, one puff");
});

test("a running subagent hangs under its session with a spirit of its own, and a click shows that session", async (t) => {
  const { fake, world, render } = await sidebar(t, {
    seed: (f) => {
      f.world.agents = [agent("t1")];
      f.world.shared.set("tsukimori.subagents", { t1: [{ id: "a1", name: "Read the docs", model: "sonnet", effort: null, at: 1_000_000 - 180_000 }] });
    },
  });
  const ids = idsOf(render());
  assert.ok(ids.indexOf("subagent-a1") > ids.indexOf("agent-t1"));
  const line = byId(render(), "subagent-a1");
  assert.match(line === undefined ? "" : textOf(line), /Read the docs 3m/u);
  // The same number of parts as the session's own row: spirit, name, time, logo.
  assert.equal(line?.kids.length, byId(render(), "agent-t1")?.kids.length);
  fire(line, "on_click", {}, world.cx);
  assert.ok(JSON.stringify(fake.ran).includes("t1-pane"));
});

// ---- what waits for the person

/** @param {string} id @param {Record<string, unknown>} [over] */
const question = (id, over = {}) => ({ id, text: `Question ${id}?`, choices: [], recommended: null, blocks: null, otherwise: null, from: "job", file: null, at: 1_000_000 - 180_000, address: "t1", ...over });

test("a question shows above the lists in every tab, and a click shows the session that asked", async (t) => {
  const { fake, world, render } = await sidebar(t, {
    seed: (f) => {
      f.world.agents = [agent("t1")];
      f.world.shared.set("tsukimori.questions", [question("a", { blocks: "the server" })]);
    },
  });
  for (const tab of ["agents", "projects", "spaces"]) {
    fire(byId(render(), `lists-tab-${tab}`), "on_click", {}, world.cx);
    const ids = idsOf(render());
    assert.ok(ids.indexOf("question-a") > ids.indexOf(`lists-tab-${tab}`), tab);
  }
  const row = byId(render(), "question-a");
  assert.match(row === undefined ? "" : textOf(row), /Question a\? holds up the server 3m/u);
  assert.ok(idsOf(render()).indexOf("question-a") < idsOf(render()).indexOf("space-api"));
  fire(row, "on_click", {}, world.cx);
  assert.ok(JSON.stringify(fake.ran).includes("t1-pane"));
});

test("with nothing waiting there is no heading", async (t) => {
  const { render } = await sidebar(t, { seed: (f) => { f.world.agents = [agent("t1")]; } });
  assert.ok(!idsOf(render()).includes("needs-you"));
});

test("an agent at a dialog is listed too, but not over the agents by priority, which show it first", async (t) => {
  const { world, render } = await sidebar(t, { seed: (f) => { f.world.agents = [agent("t1", { status: "blocked" })]; } });
  assert.ok(idsOf(render()).includes("dialog-t1"));
  fire(byId(render(), "lists-tab-agents"), "on_click", {}, world.cx);
  assert.ok(!idsOf(render()).includes("dialog-t1"));
});

test("four show, the rest on a click, and the heading folds them all", async (t) => {
  const { world, render } = await sidebar(t, {
    seed: (f) => f.world.shared.set("tsukimori.questions", ["a", "b", "c", "d", "e", "f"].map((id) => question(id, { address: null }))),
  });
  const shown = () => idsOf(render()).filter((id) => id.startsWith("question-")).length;
  assert.equal(shown(), 4);
  fire(byId(render(), "needs-you-more"), "on_click", {}, world.cx);
  assert.equal(shown(), 6);
  fire(byId(render(), "needs-you-heading"), "on_click", {}, world.cx);
  assert.equal(shown(), 0);
  assert.equal(byId(render(), "question-a")?.handlers.get("on_click"), undefined);
});
