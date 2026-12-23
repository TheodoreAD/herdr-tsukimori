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

test("in a layout without the top row the lists draw the views, and show the spaces first", async (t) => {
  const { render } = await sidebar(t);
  const ids = idsOf(render());
  assert.ok(["view-spaces", "view-recent", "view-waiting", "space-api"].every((id) => ids.includes(id)));
  assert.ok(!ids.includes("agents-list") && !ids.includes("sidebar-fold"));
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

test("the spaces list shows each space's tabs and agents beneath it, with the spirit as the agent's mark", async (t) => {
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
  fire(byId(render(), "view-waiting"), "on_click", {}, world.cx);
  assert.ok(idsOf(render()).includes("sub-t2"), "the Waiting view shows who started whom");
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

test("the Waiting view lists them under their priority, and a click shows the agent", async (t) => {
  const { render, tick, fake, world } = await sidebar(t, {
    seed: (fake) => {
      fake.world.agents = [agent("t1", { status: "blocked" }), agent("t2", { status: "working", tab: "api-t2", pane: "p2" })];
    },
  });
  await tick();
  fire(byId(render(), "view-waiting"), "on_click", {}, world.cx);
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

test("pinning an agent asks Herdr, and the view chosen is remembered", async (t) => {
  const { render, tick, fake, world } = await sidebar(t, {
    seed: (fake) => {
      fake.world.agents = [agent("t1")];
    },
  });
  await tick();
  fire(byId(render(), "view-waiting"), "on_click", {}, world.cx);
  assert.equal(byId(render(), "pin-t1"), undefined, "the pin is offered only under the pointer");
  fire(byId(render(), "agent-t1"), "on_hover", true, world.cx);
  assert.equal(byId(render(), "logo-t1"), undefined, "in the logo's place");
  fire(byId(render(), "pin-t1"), "on_click", {}, world.cx);
  assert.deepEqual(fake.ran, [{ name: "terminal.pin", args: { terminal: "t1", pinned: true } }]);
  assert.equal(fake.world.shared.get("tsukimori-sidebar.view"), "waiting");
});

test("what the agents list is called follows the setting: the tab's name, or the terminal's title", async (t) => {
  const { render, tick, world } = await sidebar(t, {
    seed: (fake) => {
      fake.world.agents = [agent("t1", { title: "✦ Fixing the login" })];
      fake.world.files.set(MOD_JSON, JSON.stringify({ settings: { agentName: "title" } }));
    },
  });
  await tick();
  fire(byId(render(), "view-waiting"), "on_click", {}, world.cx);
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
  // The status bar goes round the waiting sessions in the same order.
  assert.deepEqual(fake.world.shared.get("tsukimori-sidebar.agent-order"), ["t1", "t2"]);
});

// ---- projects

// ---- the top row and its views

/**
 * A layout with the sidebar's width, the top row and the lists, as Estro places them.
 * @param {number} width
 */
const estro = (width) => ({
  id: "root",
  children: [
    {
      id: "sidebar",
      size: { px: width },
      children: [
        { id: "sidebar-top", content: { mod: MOD_NAME, props: { view: "top" } } },
        { id: "sidebar-lists", content: { mod: MOD_NAME, props: { view: "lists" } } },
      ],
    },
  ],
});

/**
 * @param {import("node:test").TestContext} t
 * @param {string} view
 * @param {{ width?: number, mac?: boolean, more?: (fake: ReturnType<typeof createFakeHost>) => void }} [how]
 */
const placed = (t, view, { width = 268, mac = false, more = () => {} } = {}) =>
  sidebar(t, {
    view,
    seed: (f) => {
      f.world.layout = estro(width);
      if (mac) f.world.window = { platform: "macos", active: true };
      more(f);
    },
  });

const rowIds = (/** @type {import("./support/view-world.js").Node} */ tree) =>
  idsOf(tree).filter((id) => /^(sidebar-fold|view-(spaces|recent|waiting)|list-options|new-space)$/u.test(id));
const VIEWS = ["view-spaces", "view-recent", "view-waiting"];
const ROW = ["sidebar-fold", ...VIEWS];
const VIEW = "tsukimori-sidebar.view";

/** @returns {string[]} what each view's button says */
const words = (/** @type {import("./support/view-world.js").Node} */ tree) =>
  VIEWS.map((id) => textOf(byId(tree, id) ?? ""));

test("the top row has the fold button and the three views with their words, and the lists none of them", async (t) => {
  const top = await placed(t, "top");
  assert.deepEqual(rowIds(top.render()), ROW);
  assert.deepEqual(words(top.render()), ["Spaces", "Recent", "Waiting"]);
  assert.deepEqual(
    VIEWS.map((id) => byId(top.render(), id)?.tooltip),
    ["Spaces in your own order (drag to change)", "Spaces with the latest activity first", "Agents by who needs you first"],
  );
  const lists = await placed(t, "lists");
  assert.equal(byId(lists.render(), "lists-header"), undefined);
});

test("the chosen view has the selected ground, and a click chooses another", async (t) => {
  const top = await placed(t, "top");
  const lit = () => VIEWS.filter((id) => called(byId(top.render(), id), "bg")[0] === "#selected");
  assert.deepEqual(lit(), ["view-spaces"]);
  fire(byId(top.render(), "view-recent"), "on_click", {}, top.world.cx);
  assert.deepEqual(lit(), ["view-recent"]);
  assert.equal(top.fake.world.shared.get(VIEW), "recent");
});

test("a view picked on the top row is the one the lists show", async (t) => {
  const top = await placed(t, "top");
  fire(byId(top.render(), "view-waiting"), "on_click", {}, top.world.cx);
  const lists = await placed(t, "lists", { more: (f) => (f.world.shared = top.fake.world.shared) });
  assert.ok(idsOf(lists.render()).includes("agents-list"));
});

test("narrower, only the chosen view says its word", async (t) => {
  const top = await placed(t, "top", { width: 220 });
  assert.deepEqual(words(top.render()), ["Spaces", "", ""]);
  fire(byId(top.render(), "view-waiting"), "on_click", {}, top.world.cx);
  assert.deepEqual(words(top.render()), ["", "", "Waiting"]);
});

test("Waiting has a dot while somebody needs the person", async (t) => {
  const dot = async (/** @type {(fake: ReturnType<typeof createFakeHost>) => void} */ more) => {
    const top = await placed(t, "top", { more });
    return byId(top.render(), "view-waiting-dot");
  };
  assert.equal(await dot((f) => (f.world.agents = [agent("t1")])), undefined);
  assert.deepEqual(called(await dot((f) => (f.world.agents = [agent("t1", { status: "blocked" })])), "bg"), ["#blocked"]);
  assert.ok(
    await dot((f) => {
      f.world.agents = [agent("t1", { status: "idle" })];
      f.world.shared.set("tsukimori.questions", [question("a", { blocks: "x" })]);
    }),
  );
});

test("the views the lists draw themselves have the dot too", async (t) => {
  const { render } = await sidebar(t, { seed: (f) => (f.world.agents = [agent("t1", { status: "blocked" })]) });
  assert.ok(byId(render(), "view-waiting-dot"));
});

test("the setting says where the list starts, on the top row and in the lists alike", async (t) => {
  const seed = (/** @type {ReturnType<typeof createFakeHost>} */ f) =>
    f.world.files.set(MOD_JSON, JSON.stringify({ settings: { view: "waiting" } }));
  const top = await placed(t, "top", { more: seed });
  assert.equal(called(byId(top.render(), "view-waiting"), "bg")[0], "#selected");
  const lists = await placed(t, "lists", { more: seed });
  assert.ok(idsOf(lists.render()).includes("agents-list"));
  assert.equal(lists.fake.world.shared.get(VIEW), undefined, "nothing was chosen, so nothing is kept");
});

test("the old tab and order become the chosen view once, and are not written again", async (t) => {
  const kept = async (/** @type {(fake: ReturnType<typeof createFakeHost>) => void} */ seed) => {
    const { fake } = await sidebar(t, { seed });
    return ["view", "tab", "spaces-sort"].map((key) => fake.world.shared.get(`tsukimori-sidebar.${key}`));
  };
  assert.deepEqual(await kept((f) => f.world.storage.set("lists-tab", "agents")), ["waiting", undefined, undefined]);
  assert.deepEqual(await kept((f) => f.world.shared.set("tsukimori-sidebar.tab", "agents")), ["waiting", "agents", undefined]);
  assert.deepEqual(await kept((f) => f.world.shared.set("tsukimori-sidebar.spaces-sort", "recent")), ["recent", undefined, "recent"]);
  assert.deepEqual(
    await kept((f) => {
      f.world.shared.set(VIEW, "spaces");
      f.world.shared.set("tsukimori-sidebar.tab", "agents");
    }),
    ["spaces", "agents", undefined],
  );
  assert.deepEqual(await kept((f) => f.world.storage.set("lists-tab", "projects")), [undefined, undefined, undefined]);
});

test("a layout block of spaces follows Recent, and one of agents is always by who needs you", async (t) => {
  const spaces = await sidebar(t, {
    view: "spaces",
    seed: (f) => {
      f.addPane(f.addSpace("second", { tabs: [{ id: "second-t1", name: "1", named: false, settled: false, status: "working", changed_at: 50, working_since: 50 }] }));
    },
  });
  await spaces.tick();
  const order = () => idsOf(spaces.render()).filter((id) => id.startsWith("space-"));
  assert.deepEqual(order(), ["space-api", "space-second"]);
  spaces.fake.world.shared.set(VIEW, "recent");
  assert.deepEqual(order(), ["space-second", "space-api"]);
  const agents = await sidebar(t, {
    view: "agents",
    seed: (f) => {
      f.world.agents = [agent("t1"), agent("t2", { status: "blocked", tab: "api-t2", pane: "p2" })];
      f.world.shared.set(VIEW, "recent");
    },
  });
  const ids = idsOf(agents.render());
  assert.ok(ids.indexOf("heading-sec-4") < ids.indexOf("heading-sec-2"));
});

test("beside macOS' window buttons the chosen view alone says its word, and the lists draw nothing", async (t) => {
  const top = await placed(t, "top", { mac: true });
  assert.deepEqual(words(top.render()), ["Spaces", "", ""]);
  const lists = await placed(t, "lists", { mac: true });
  assert.equal(byId(lists.render(), "lists-header"), undefined);
});

test("narrower beside them the lists draw the views under the row, with every word", async (t) => {
  const top = await placed(t, "top", { mac: true, width: 230 });
  assert.deepEqual(rowIds(top.render()), ["sidebar-fold"]);
  const lists = await placed(t, "lists", { mac: true, width: 231 });
  assert.deepEqual(rowIds(lists.render()), VIEWS);
  assert.deepEqual(words(lists.render()), ["Spaces", "Recent", "Waiting"]);
});

test("on a rail the top row is the fold button alone, which brings back the width it had", async (t) => {
  const top = await placed(t, "top");
  fire(byId(top.render(), "sidebar-fold"), "on_click", {}, top.world.cx);
  assert.deepEqual(top.fake.ran, [{ name: "layout.resize", args: { id: "sidebar", px: 44 } }]);
  assert.equal(top.fake.world.shared.get("sidebar.collapsed"), true);
  top.fake.world.layout = estro(44);
  assert.deepEqual(rowIds(top.render()), ["sidebar-fold"]);
  fire(byId(top.render(), "sidebar-fold"), "on_click", {}, top.world.cx);
  assert.deepEqual(top.fake.ran[1], { name: "layout.resize", args: { id: "sidebar", px: 268 } });
  assert.equal(top.fake.world.shared.get("sidebar.collapsed"), false);
});

// ---- managing projects on their headings

const PROJECTS = "tsukimori-sidebar.projects";
const ASKED = "tsukimori-sidebar.asked";

/**
 * A sidebar with one project, "Work", that no space is in.
 * @param {import("node:test").TestContext} t
 */
async function withProject(t) {
  const made = await sidebar(t, {
    seed: (f) => f.world.shared.set(PROJECTS, { projects: [{ id: "p", name: "Work" }], assigned: [], folded: [] }),
  });
  /** @returns {string[]} */
  const names = () => /** @type {{ projects: { name: string }[] }} */ (made.fake.world.shared.get(PROJECTS)).projects.map((one) => one.name);
  /** The state of the field the list shows. */
  const field = () => {
    const input = byId(made.render(), "project-name-row")?.kids[1];
    const state = typeof input === "object" ? input.kids[0] : undefined;
    return /** @type {{ value: () => string, type: (text: string) => void, submit: (cx: unknown) => void }} */ (called(/** @type {never} */ (state), "state")[0]);
  };
  const hover = (/** @type {string} */ id) => fire(byId(made.render(), `project-${id}`), "on_hover", true, made.world.cx);
  return { ...made, names, field, hover };
}

test("a heading offers its pencil and bin only under the pointer, and Main has neither", async (t) => {
  const { render, hover } = await withProject(t);
  assert.equal(byId(render(), "rename-p"), undefined);
  hover("p");
  assert.ok(byId(render(), "rename-p") && byId(render(), "remove-p"));
  hover("main");
  assert.equal(byId(render(), "rename-main") ?? byId(render(), "remove-main"), undefined);
});

test("the pencil turns the heading into a field: Enter saves, a taken name says so, Escape leaves it", async (t) => {
  const { render, world, names, field, hover } = await withProject(t);
  hover("p");
  fire(byId(render(), "rename-p"), "on_click", {}, world.cx);
  assert.equal(byId(render(), "project-p"), undefined);
  assert.equal(field().value(), "Work");
  field().type("main");
  field().submit(world.cx);
  assert.match(textOf(byId(render(), "project-name-problem") ?? ""), /That project exists/u);
  fire(byId(render(), "project-name-row"), "on_key_down", { key: "escape" }, world.cx);
  assert.deepEqual(names(), ["Work"]);
  assert.ok(byId(render(), "project-p"));
  fire(byId(render(), "rename-p"), "on_click", {}, world.cx);
  field().type("Clients");
  field().submit(world.cx);
  assert.deepEqual(names(), ["Clients"]);
});

test("the bin asks in place, and only a second click in time removes", async (t) => {
  const { render, fake, world, names, hover } = await withProject(t);
  const bin = () => fire(byId(render(), "remove-p"), "on_click", {}, world.cx);
  hover("p");
  bin();
  assert.match(textOf(byId(render(), "confirm-p") ?? ""), /Remove\? Its spaces go to Main/u);
  fake.world.now += 3000;
  hover("p");
  assert.equal(byId(render(), "confirm-p"), undefined, "the question lapses");
  bin();
  assert.deepEqual(names(), ["Work"]);
  fake.world.now += 1000;
  bin();
  assert.deepEqual(names(), []);
});

test("a fresh request for a new project opens a field at the top of the list, an old one does not", async (t) => {
  const { render, fake, world, names, field } = await withProject(t);
  fake.world.shared.set(ASKED, { what: "new-project", space: "api", at: fake.world.now - 60_000 });
  assert.equal(byId(render(), "project-name"), undefined);
  fake.world.shared.set(ASKED, { what: "new-project", space: "api", at: fake.world.now });
  assert.equal(idsOf(byId(render(), "spaces-list") ?? "")[1], "project-name");
  field().type("Home");
  field().submit(world.cx);
  assert.deepEqual(names(), ["Work", "Home"]);
  assert.equal(byId(render(), "project-name"), undefined, "and the same request does not open it again");
});

test("a new project asked for during a rename starts with an empty field", async (t) => {
  const { render, fake, world, field, hover } = await withProject(t);
  hover("p");
  fire(byId(render(), "rename-p"), "on_click", {}, world.cx);
  fake.world.shared.set(ASKED, { what: "new-project", space: "api", at: fake.world.now });
  render();
  for (const timer of world.later) timer.body(world.cx);
  assert.equal(field().value(), "");
});

// ---- moving a space

/**
 * Main with "api" (two agents beneath it) and "second", and the project "Work" with "third". With `empty`, a
 * project with no space too.
 * @param {import("node:test").TestContext} t
 * @param {{ view?: string, projects?: boolean }} [how]
 */
async function threeSpaces(t, { view = "spaces", projects = true } = {}) {
  const made = await sidebar(t, {
    seed: (f) => {
      for (const id of ["second", "third"]) {
        f.addPane(f.addSpace(id));
        f.addRepo(`/work/${id}`);
      }
      f.world.agents = [agent("t1")];
      f.world.shared.set("tsukimori-sidebar.view", view);
      if (projects)
        f.world.shared.set(PROJECTS, {
          projects: [
            { id: "p", name: "Work" },
            { id: "e", name: "Empty" },
          ],
          assigned: [{ space: "third", machine: null, folder: "/work/third", project: "p" }],
          folded: [],
        });
    },
  });
  await made.tick();
  const { render, world, fake } = made;
  const node = (/** @type {string} */ id) => byId(render(), id);
  /** @param {number} y window px */
  const press = (/** @type {string} */ space, y = 0) =>
    fire(node(`space-${space}`), "on_mouse_down:left", { position: { x: 50, y } }, world.cx);
  const event = (/** @type {number} */ y, height = 26, at = 10) => ({
    position: { x: 50, y },
    local_position: { x: 46, y: at },
    bounds: { x: 4, y: y - at, width: 260, height },
    pressed_button: "left",
  });
  /** The list's own view of the pointer, which it gets wherever the pointer is. */
  const inList = (/** @type {number} */ y, x = 46, button = /** @type {string | null} */ ("left")) => ({
    position: { x: x + 4, y },
    local_position: { x, y },
    bounds: { x: 4, y: 0, width: 260, height: 600 },
    pressed_button: button ?? undefined,
  });
  /** Moves the pointer to a height within the element with this id. */
  const over = (/** @type {string} */ id, /** @type {number} */ at, y = 200, height = 26) => {
    const move = event(y, height, at);
    fire(node("spaces-list"), "on_window_mouse_move", inList(y), world.cx);
    fire(node(id), "on_mouse_move", move, world.cx);
  };
  const release = (x = 46, y = 200) => fire(node("spaces-list"), "on_window_mouse_up:left", inList(y, x), world.cx);
  /** Where the lines and marks are: each as `<element>:<line or mark>`. */
  const shown = () => {
    const tree = render();
    return idsOf(tree).flatMap((id) =>
      id.startsWith("group-") || id.startsWith("project-")
        ? idsOf(byId(tree, id) ?? "")
            .filter((inner) => inner.startsWith("drop-"))
            .map((inner) => `${id}:${inner}`)
        : [],
    );
  };
  const assigned = () =>
    /** @type {{ assigned: { space: string, project: string }[] }} */ (fake.world.shared.get(PROJECTS)).assigned.map(
      (entry) => `${entry.space}>${entry.project}`,
    );
  return { ...made, node, press, over, release, shown, assigned, inList };
}

const dimmed = (/** @type {import("./support/view-world.js").Node | undefined} */ node) => called(node, "opacity")[0] === 0.5;

test("a drag down draws the line under the group below, and the release does that", async (t) => {
  const { fake, press, over, release, shown, node } = await threeSpaces(t);
  press("api");
  over("group-second", 20);
  assert.deepEqual(shown(), ["group-second:drop-line-after"]);
  assert.ok(dimmed(node("group-api")) && !dimmed(node("group-second")));
  release();
  assert.deepEqual(fake.ran, [{ name: "space.move", args: { id: "second", index: 1 } }]);
  assert.deepEqual(shown(), []);
  assert.equal(dimmed(node("group-api")), false);
});

test("a drag up draws the line over the group above, and the release does that", async (t) => {
  const { fake, press, over, release, shown } = await threeSpaces(t);
  press("second", 100);
  over("group-api", 4, 40, 60);
  assert.deepEqual(shown(), ["group-api:drop-line-before"]);
  release();
  assert.deepEqual(fake.ran, [{ name: "space.move", args: { id: "second", index: 1 } }]);
});

test("the sessions beneath a space are part of it: low among them is after the group", async (t) => {
  const { press, over, shown, node } = await threeSpaces(t);
  assert.ok(byId(node("group-api"), "agent-t1"), "the session is inside the group that reports the pointer");
  press("second", 100);
  over("group-api", 70, 90, 80);
  assert.deepEqual(shown(), [], "after api is where second already is");
  over("group-api", 10, 30, 80);
  assert.deepEqual(shown(), ["group-api:drop-line-before"]);
});

test("a space over another project's heading, or its empty row, marks that heading and joins it", async (t) => {
  const { fake, press, over, release, shown, assigned } = await threeSpaces(t);
  press("api");
  over("project-main", 10);
  assert.deepEqual(shown(), [], "its own project takes nothing");
  over("empty-e", 10);
  assert.deepEqual(shown(), ["project-e:drop-target-e"]);
  over("project-p", 10);
  assert.deepEqual(shown(), ["project-p:drop-target-p"]);
  release();
  assert.deepEqual(assigned(), ["third>p", "api>p"]);
  assert.deepEqual(fake.ran, [], "the order stays");
});

test("a place in another project takes the space there and into that order", async (t) => {
  const { fake, press, over, release, shown, assigned } = await threeSpaces(t);
  press("api");
  over("group-third", 20);
  assert.deepEqual(shown(), ["group-third:drop-line-after"]);
  release();
  assert.deepEqual(assigned(), ["third>p", "api>p"]);
  assert.deepEqual(fake.ran.map((one) => one.args), [
    { id: "second", index: 1 },
    { id: "third", index: 2 },
  ]);
});

test("by latest activity there is no line, and another project's heading is marked from anywhere in it", async (t) => {
  const { fake, press, over, release, shown, assigned } = await threeSpaces(t, { view: "recent" });
  press("api");
  over("group-second", 20);
  assert.deepEqual(shown(), []);
  over("group-third", 2);
  assert.deepEqual(shown(), ["project-p:drop-target-p"]);
  release();
  assert.deepEqual(assigned(), ["third>p", "api>p"]);
  assert.deepEqual(fake.ran, []);
});

test("a release off the list, a move without the button, or a pointer off every group drops nothing", async (t) => {
  const { fake, press, over, release, shown, node, world, inList } = await threeSpaces(t);
  press("api");
  over("group-second", 20);
  release(300);
  assert.deepEqual(fake.ran, []);

  press("api");
  over("group-second", 20);
  fire(node("spaces-list"), "on_window_mouse_move", inList(500), world.cx);
  assert.deepEqual(shown(), [], "over nothing that takes a drop");
  release(46, 500);
  assert.deepEqual(fake.ran, []);

  press("api");
  over("group-second", 20);
  fire(node("spaces-list"), "on_window_mouse_move", inList(200, 46, null), world.cx);
  assert.deepEqual(shown(), []);
  assert.equal(dimmed(node("group-api")), false);
  release();
  assert.deepEqual(fake.ran, []);
});

test("a press that barely slips is a click: nothing dims, and the space shows", async (t) => {
  const { fake, press, release, node, world, inList } = await threeSpaces(t);
  press("second", 100);
  fire(node("spaces-list"), "on_window_mouse_move", inList(102), world.cx);
  assert.equal(dimmed(node("group-second")), false);
  release(46, 102);
  fire(node("space-second"), "on_click", {}, world.cx);
  assert.deepEqual(fake.ran, [{ name: "space.select", args: { id: "second" } }]);
});

test("a drag that comes back to its own row is no click", async (t) => {
  const { fake, press, over, release, node, world } = await threeSpaces(t);
  press("second", 100);
  over("group-second", 10, 130);
  release(46, 130);
  fire(node("space-second"), "on_click", {}, world.cx);
  assert.deepEqual(fake.ran, []);
});

/**
 * Three spaces whose move glyph opens into `opened`.
 * @param {import("node:test").TestContext} t
 * @param {Parameters<typeof threeSpaces>[1]} [how]
 */
async function withGlyph(t, how) {
  const made = await threeSpaces(t, how);
  /** @type {import("../../../config/herdr-app/mods/tsukimori-sidebar/flows/host-type.js").OverlaySpec[]} */
  const opened = [];
  made.fake.host.openOverlay = (spec) => {
    opened.push(spec);
    return "overlay-1";
  };
  /** Opens the menu of a space and picks a line of it, as the popup does: another copy of the mod. */
  const choose = async (/** @type {string} */ space, /** @type {string} */ choice) => {
    fire(made.node(`space-${space}`), "on_hover", true, made.world.cx);
    fire(made.node(`move-${space}`), "on_click", {}, made.world.cx);
    const popup = await sidebar(t, {
      seed: (f) => {
        f.world.props = { ...opened.at(-1)?.props, overlay: "overlay-1" };
        f.world.shared = made.fake.world.shared;
        f.world.now = made.fake.world.now;
      },
    });
    fire(byId(popup.render(), choice), "on_click", {}, popup.world.cx);
    assert.deepEqual(popup.fake.closed, ["overlay-1"]);
    // The stand-in for `herdr` answers from the last world loaded: the list's again.
    /** @type {Record<string, unknown>} */ (globalThis).__sidebar = made.fake;
    // The list sees the request when it draws, and carries a move out after the draw.
    made.render();
    for (const timer of made.world.later.splice(0)) timer.body(made.world.cx);
  };
  return { ...made, opened, choose };
}

test("the move glyph is on a main space of this computer under the pointer, and opens a menu beneath it", async (t) => {
  const { render, node, world, opened } = await withGlyph(t);
  assert.equal(node("move-api"), undefined);
  fire(node("space-api"), "on_hover", true, world.cx);
  assert.equal(node("move-second"), undefined);
  fire(node("move-api"), "on_mouse_down:left", { bounds: { x: 240, y: 100, width: 22, height: 22 } }, world.cx);
  fire(node("move-api"), "on_click", {}, world.cx);
  const [spec] = opened;
  assert.deepEqual([spec?.kind, /** @type {{ at?: unknown }} */ (spec).at, spec?.props?.up, spec?.props?.down], ["popup", { x: 62, y: 128 }, false, true]);
  fire(node("space-api"), "on_hover", false, world.cx);
  assert.ok(!idsOf(render()).includes("move-api"));
});

test("a space under the pointer has a + before the move glyph, which shows it and opens Herdr's new menu", async (t) => {
  const { render, node, world, fake, opened } = await withGlyph(t);
  assert.equal(node("new-here-second"), undefined);
  fire(node("space-second"), "on_hover", true, world.cx);
  const ids = idsOf(render());
  assert.ok(ids.indexOf("new-here-second") < ids.indexOf("move-second"));
  assert.equal(node("new-here-second")?.tooltip, "New session here");
  const kept = { stopped: 0 };
  const cx = { ...world.cx, stop_propagation: () => (kept.stopped += 1) };
  fire(node("new-here-second"), "on_mouse_down:left", { bounds: { x: 240, y: 100, width: 22, height: 22 } }, cx);
  fire(node("new-here-second"), "on_click", {}, cx);
  assert.equal(kept.stopped, 2, "neither the press nor the click reaches the row");
  assert.deepEqual(fake.ran, [{ name: "space.select", args: { id: "second" } }]);
  assert.deepEqual(opened, [{ mod: "new-menu", kind: "popup", width: 250, height: 512, at: { x: 12, y: 128 } }]);
});

test("a worktree has the + too, and a space of another machine has none", async (t) => {
  const { render, tick, world } = await sidebar(t, {
    seed: (fake) => {
      fake.addPane(fake.addSpace("wt"));
      fake.addRepo("/work/wt", { top: "/work/wt", common: "/work/api/.git", head: "refs/heads/fix" });
      fake.addRepo("/work/api", { common: "/work/api/.git", head: "refs/heads/feature" });
      fake.addPane(fake.addSpace("far", { machine: "box" }));
      fake.world.machines = [
        { name: null, layout: "ready" },
        { name: "box", layout: "ready" },
      ];
    },
  });
  await tick();
  const offered = (/** @type {string} */ id) => {
    assert.ok(byId(render(), `space-${id}`), id);
    fire(byId(render(), `space-${id}`), "on_hover", true, world.cx);
    return byId(render(), `new-here-${id}`) !== undefined;
  };
  assert.deepEqual([offered("wt"), offered("far")], [true, false]);
});

test("a worktree has no move glyph", async (t) => {
  const { render, tick, world } = await sidebar(t, {
    seed: (fake) => {
      fake.addPane(fake.addSpace("wt"));
      fake.addRepo("/work/wt", { top: "/work/wt", common: "/work/api/.git", head: "refs/heads/fix" });
    },
  });
  await tick();
  fire(byId(render(), "space-wt"), "on_hover", true, world.cx);
  assert.equal(byId(render(), "move-wt"), undefined);
});

test("Move down and Move up change Herdr's order within the project, once", async (t) => {
  const { fake, choose, render, world } = await withGlyph(t);
  await choose("api", "move-down");
  assert.deepEqual(fake.ran, [{ name: "space.move", args: { id: "second", index: 1 } }]);
  render();
  assert.equal(world.later.length, 0, "the request is not carried out again");
  assert.equal(fake.world.shared.get(ASKED), null);
  fake.ran.length = 0;
  fake.world.now += 1;
  await choose("second", "move-up");
  assert.deepEqual(fake.ran, [{ name: "space.move", args: { id: "second", index: 1 } }]);
});

test("a project picked in the menu takes the space, and the one it is in only closes it", async (t) => {
  const { fake, choose, assigned } = await withGlyph(t);
  await choose("api", "move-to-main");
  assert.deepEqual(assigned(), ["third>p"]);
  assert.equal(fake.world.shared.get(ASKED), undefined);
  await choose("api", "move-to-p");
  assert.deepEqual(assigned(), ["third>p", "api>p"]);
});

test("New project from a space's menu asks its name, and moves the space in once it is saved", async (t) => {
  const { fake, choose, render, assigned, world } = await withGlyph(t, { projects: false });
  await choose("api", "move-new-project");
  const input = byId(render(), "project-name-row")?.kids[1];
  const state = typeof input === "object" ? input.kids[0] : undefined;
  const field = /** @type {{ type: (text: string) => void, submit: (cx: unknown) => void }} */ (called(/** @type {never} */ (state), "state")[0]);
  field.type("Home");
  field.submit(world.cx);
  const stored = /** @type {{ projects: { id: string, name: string }[] }} */ (fake.world.shared.get(PROJECTS));
  assert.deepEqual(stored.projects.map((one) => one.name), ["Home"]);
  assert.deepEqual(assigned(), [`api>${stored.projects[0]?.id}`]);
});

test("New project asked for under Recent shows the spaces in the user's own order", async (t) => {
  const { fake, choose, render } = await withGlyph(t, { view: "recent" });
  await choose("api", "move-new-project");
  assert.equal(fake.world.shared.get("tsukimori-sidebar.view"), "spaces");
  assert.ok(byId(render(), "project-name-row"));
});

test("the menu by latest activity offers no moves up or down", async (t) => {
  const { node, world, opened } = await withGlyph(t, { view: "recent" });
  fire(node("space-second"), "on_hover", true, world.cx);
  fire(node("move-second"), "on_click", {}, world.cx);
  assert.deepEqual([opened[0]?.kind, opened[0]?.props?.up, opened[0]?.props?.down], ["dialog", false, false]);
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

test("the line over a session looks like its row, and has the pane's buttons under the pointer", async (t) => {
  const { render, fake, world } = await sidebar(t, {
    seed: (f) => {
      f.world.props = { view: "pane", pane: "api-p1" };
      f.world.panes = f.world.panes.map((pane) => ({ ...pane, terminal: "t1", program: PROGRAM, focused: true }));
      f.world.agents = [agent("t1", { pane: "api-p1", status: "idle" })];
      f.world.shared.set("tsukimori-sidebar.agent-changes", { t1: { s: "idle", at: f.world.now - 5 * 60_000 } });
    },
  });
  const line = () => byId(render(), "pane-line-api-p1");
  assert.match(textOf(line() ?? ""), /api.*backend.*5m/u);
  assert.ok(!textOf(line() ?? "").includes("Claude Code"));
  assert.equal(byId(render(), "pane-close-api-p1"), undefined);
  fire(line(), "on_hover", true, world.cx);
  for (const name of ["split-right", "split-down", "zoom", "close"])
    fire(byId(render(), `pane-${name}-api-p1`), "on_click", {}, world.cx);
  assert.deepEqual(fake.ran, [
    { name: "pane.split", args: { direction: "right", pane: "api-p1" } },
    { name: "pane.split", args: { direction: "down", pane: "api-p1" } },
    { name: "pane.zoom", args: { pane: "api-p1" } },
    { name: "pane.close", args: { pane: "api-p1" } },
  ]);
});

test("the lists share when each agent changed, and take over what they kept before", async (t) => {
  const { fake, tick } = await sidebar(t, {
    seed: (f) => {
      f.world.agents = [agent("t1", { status: "idle" })];
      f.world.storage.set("agent-changes", JSON.stringify({ t1: { s: "idle", at: 7 } }));
    },
  });
  await tick();
  assert.deepEqual(fake.world.shared.get("tsukimori-sidebar.agent-changes"), { t1: { s: "idle", at: 7 } });
});

test("the line over a pane that has closed is empty", async (t) => {
  const { render } = await sidebar(t, { seed: (f) => (f.world.props = { view: "pane", pane: "gone" }) });
  assert.deepEqual(idsOf(render()), []);
});

test("the spaces view and the agents view draw one list each", async (t) => {
  const spaces = await sidebar(t, { view: "spaces" });
  assert.ok(idsOf(spaces.render()).includes("space-api"));
  assert.ok(!idsOf(spaces.render()).includes("view-spaces"));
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

test("a click on a subagent opens it in the session panel, where the layout has one", async (t) => {
  const PANEL = { id: "panel", type: "column", hidden: true, children: [{ id: "body", type: "stack", children: [{ id: "session", content: { mod: "session-panel" } }] }] };
  const BAR = { id: "bar", content: { mod: "session-panel", props: { view: "status" } } };
  const clicked = async (/** @type {unknown[]} */ children, /** @type {string | null} */ call) => {
    const { fake, world, render } = await sidebar(t, {
      seed: (f) => {
        f.world.agents = [agent("t1")];
        f.world.layout = { id: "root", type: "row", children };
        f.world.shared.set("tsukimori.subagents", { t1: [{ id: "a1", name: "Read", model: "sonnet", effort: null, at: 1, call }] });
      },
    });
    fire(byId(render(), "subagent-a1"), "on_click", {}, world.cx);
    return { ran: fake.ran, note: fake.world.shared.get("tsukimori.open-call"), now: fake.world.now };
  };
  const { ran, note, now } = await clicked([BAR, PANEL], "toolu_1");
  assert.deepEqual(note, { address: "t1", call: "toolu_1", panel: "session", at: now });
  assert.deepEqual(ran.slice(-3).map(({ name, args }) => [name, args]), [
    ["pane.focus", { pane: "t1-pane" }],
    ["layout.select", { stack: "body", child: "session" }],
    ["layout.show", { id: "panel" }],
  ]);
  for (const [children, call] of /** @type {[unknown[], string | null][]} */ ([[[BAR], "toolu_1"], [[PANEL], null]])) {
    const other = await clicked(children, call);
    assert.deepEqual([other.note, other.ran.at(-1)?.name], [undefined, "pane.focus"], "the session alone");
  }
});

// ---- the questions of a session

/** @param {string} id @param {Record<string, unknown>} [over] */
const question = (id, over = {}) => ({ id, title: null, text: `Question ${id}?`, choices: [], recommended: null, blocks: null, otherwise: null, from: "job", file: null, at: 1_000_000 - 180_000, address: "t1", ...over });

/**
 * A sidebar over these agents and questions.
 * @param {import("node:test").TestContext} t
 * @param {object[]} questions
 * @param {object[]} [agents]
 * @param {(fake: ReturnType<typeof createFakeHost>) => void} [more]
 */
const asking = (t, questions, agents = [agent("t1")], more = () => {}) =>
  sidebar(t, {
    seed: (f) => {
      f.world.agents = agents;
      f.world.shared.set("tsukimori.questions", questions);
      more(f);
    },
  });

/** A click that records whether it was kept from the row it is on. */
const click = (/** @type {import("./support/view-world.js").Cx} */ cx) => {
  const kept = { stopped: false };
  return { kept, cx: { ...cx, stop_propagation: () => (kept.stopped = true) } };
};

test("a session with open questions has a pill where its age was, which leaves the row's click alone", async (t) => {
  const { render, tick, fake, world } = await asking(t, [question("a"), question("b")]);
  await tick();
  const pill = byId(render(), "asks-t1");
  assert.equal(textOf(pill ?? ""), "? 2");
  assert.equal(pill?.tooltip, "2 questions for you: click to show");
  assert.deepEqual(called(pill, "text_color"), ["#blocked"]);
  assert.doesNotMatch(textOf(byId(render(), "agent-t1") ?? ""), /<1m/u);
  const press = click(world.cx);
  fire(pill, "on_click", {}, press.cx);
  assert.ok(press.kept.stopped);
  assert.deepEqual(fake.ran, []);
  assert.equal(byId(render(), "asks-t1")?.tooltip, "2 questions for you: click to hide");
});

test("a pinned session keeps its pin beside the pill", async (t) => {
  const { render } = await asking(t, [question("a")], [agent("t1", { pinned: true })]);
  assert.equal(textOf(byId(render(), "asks-t1") ?? ""), "? 1");
  assert.ok(byId(render(), "pin-t1"));
});

/**
 * @param {import("./support/view-world.js").Node} node
 * @param {string} id
 * @returns {import("./support/view-world.js").Node | undefined} the element that holds the one with that id
 */
function parentOf(node, id) {
  for (const kid of node.kids) {
    if (typeof kid !== "object") continue;
    const found = kid.id === id ? node : parentOf(kid, id);
    if (found !== undefined) return found;
  }
  return undefined;
}

test("the bullets are folded at first, and show under the session before its subagents, in one tree", async (t) => {
  const { render, world } = await asking(t, [question("a", { title: "Port", blocks: "the server" }), question("b")], [agent("t1")], (f) => {
    f.world.shared.set("tsukimori.subagents", { t1: [{ id: "a1", name: "Read the docs", model: "sonnet", effort: null, at: 1_000_000 }] });
  });
  const questions = () => idsOf(render()).filter((id) => id.startsWith("question-"));
  assert.deepEqual(questions(), []);
  fire(byId(render(), "asks-t1"), "on_click", {}, world.cx);
  assert.deepEqual(questions(), ["question-a", "question-b"]);
  const ids = idsOf(render());
  assert.ok(ids.indexOf("agent-t1") < ids.indexOf("question-a") && ids.indexOf("question-b") < ids.indexOf("subagent-a1"));
  const row = byId(render(), "question-a");
  assert.equal(textOf(row ?? ""), "Port 3m");
  assert.match(row?.tooltip ?? "", /^Question a\?\nHolds up: the server/u);
  const bullet = (/** @type {string} */ id) => called(/** @type {never} */ (byId(render(), id)?.kids[0]), "bg");
  assert.deepEqual([bullet("question-a"), bullet("question-b")], [["#blocked"], ["#dim"]]);
  // Each bullet branches off the same line the subagent ends: it goes on past them.
  const branch = (/** @type {string} */ id) => {
    const rail = /** @type {import("./support/view-world.js").Node} */ (parentOf(render(), id)?.kids[0]);
    return called(/** @type {never} */ (rail.kids[0]), "h")[0];
  };
  assert.deepEqual([branch("question-b"), branch("subagent-a1")], [26, 13]);
  fire(byId(render(), "asks-t1"), "on_click", {}, world.cx);
  assert.deepEqual(questions(), []);
});

test("a resting session with a question shows the blocked creature, a working one does not", async (t) => {
  /** @param {string} status */
  const mark = async (status) => {
    const { render } = await asking(t, [question("a")], [agent("t1", { status })]);
    return JSON.stringify(byId(render(), "agent-t1")?.kids[0], (_key, value) => (value instanceof Map ? [...value] : value));
  };
  const blocked = await mark("blocked");
  assert.equal(await mark("idle"), blocked);
  assert.equal(await mark("done"), blocked);
  assert.notEqual(await mark("working"), blocked);
});

test("a click on a bullet opens its card as a popup of this mod, handed the question and the session", async (t) => {
  /** @type {import("../../../config/herdr-app/mods/tsukimori-sidebar/flows/host-type.js").OverlaySpec[]} */
  const opened = [];
  const { render, world } = await asking(t, [question("a")], [agent("t1")], (f) => {
    f.host.openOverlay = (spec) => {
      opened.push(spec);
      return "overlay-1";
    };
  });
  fire(byId(render(), "asks-t1"), "on_click", {}, world.cx);
  fire(byId(render(), "question-a"), "on_click", {}, world.cx);
  const [spec] = opened;
  assert.deepEqual(
    { mod: spec?.mod, kind: spec?.kind, width: spec?.width, view: spec?.props?.view, target: spec?.props?.target },
    { mod: MOD_NAME, kind: "popup", width: 380, view: "question", target: { space: "api", tab: "api-t1", pane: "t1-pane" } },
  );
  assert.ok((spec?.height ?? 0) >= 140);
});

/**
 * @param {import("node:test").TestContext} t
 * @param {object} props what the popup is opened with
 */
const card = (t, props) => sidebar(t, { seed: (f) => (f.world.props = { view: "question", overlay: "overlay-7", ...props }) });

test("the card of a question from a reply can dismiss it, and one on the list cannot be", async (t) => {
  const reply = question("reply-1", { text: "Merge it?", from: null, reply: true });
  /** @type {string[]} */
  const closed = [];
  const { render, fake } = await sidebar(t, {
    seed: (f) => {
      f.world.props = { view: "question", overlay: "overlay-7", question: reply, target: { space: "api", tab: "api-t1", pane: "t1-pane" } };
      f.world.shared.set("tsukimori.questions", [reply, question("b")]);
      f.host.closeOverlay = (id) => void closed.push(id);
    },
  });
  assert.equal(textOf(byId(render(), "question-card") ?? ""), "Merge it? At the end of its last reply, 3m ago Go to the session No answer needed");
  fire(byId(render(), "question-dismiss"), "on_click", {}, {});
  assert.deepEqual(closed, ["overlay-7"]);
  assert.deepEqual(fake.world.shared.get("tsukimori.dismissed-questions"), ["reply-1"]);
  assert.deepEqual(/** @type {{ id: string }[]} */ (fake.world.shared.get("tsukimori.questions")).map((one) => one.id), ["b"]);
  const listed = await card(t, { question: question("b"), target: { space: "api", tab: "api-t1", pane: "t1-pane" } });
  assert.equal(byId(listed.render(), "question-dismiss"), undefined);
});

test("the card says the whole question and goes to the session, closing itself", async (t) => {
  const asked = question("a", { title: "Port", choices: ["80", "8080"], recommended: 2, blocks: "the server", otherwise: "it waits", file: "notes.md" });
  const { render, fake } = await card(t, { question: asked, target: { space: "api", tab: "api-t1", pane: "t1-pane" } });
  assert.equal(
    textOf(render()),
    "Port Question a? Holds up: the server 1. 80 2. 8080 (recommended) Without an answer: it waits Details: notes.md Asked by job, 3m ago Go to the session",
  );
  fire(byId(render(), "question-go"), "on_click", {}, {});
  assert.deepEqual(fake.closed, ["overlay-7"]);
  assert.deepEqual(fake.ran.map((one) => one.name), ["space.select", "tab.select", "pane.focus"]);
});

test("the card of an ended session says how to answer it instead", async (t) => {
  const { render } = await card(t, { question: question("3f9c", { address: null }), target: null });
  assert.equal(byId(render(), "question-go"), undefined);
  assert.match(textOf(render()), /Its session has ended\. Answer 3f9c in any session\./u);
});

test("questions of ended sessions sit folded above the list, whichever view it is in", async (t) => {
  const { render, world } = await asking(t, [question("a", { address: null }), question("b", { address: "gone" })]);
  for (const view of ["spaces", "recent", "waiting"]) {
    fire(byId(render(), `view-${view}`), "on_click", {}, world.cx);
    const ids = idsOf(render());
    assert.ok(ids.indexOf("ended-questions") < ids.indexOf("agent-t1"), view);
    assert.match(textOf(byId(render(), "ended-questions") ?? ""), /ASKED BY ENDED SESSIONS 2/u);
    assert.equal(ids.includes("question-a"), false);
  }
  fire(byId(render(), "ended-questions"), "on_click", {}, world.cx);
  assert.ok(["question-a", "question-b"].every((id) => idsOf(render()).includes(id)));
  assert.equal(byId(render(), "asks-t1"), undefined);
});

test("with no question there is no pill and no heading", async (t) => {
  const { render } = await asking(t, []);
  assert.ok(!idsOf(render()).some((id) => id.startsWith("asks-") || id === "ended-questions"));
});

test("a sub-agent without a tab carries its own questions, one column further in", async (t) => {
  const { render, world } = await asking(t, [question("a", { address: "t3" })], [agent("t1")], (f) => {
    f.world.terminals = [{ address: "t3", parent: "t1", state: "live", status: "working", name: "helper" }];
  });
  fire(byId(render(), "asks-t3"), "on_click", {}, world.cx);
  const ids = idsOf(render());
  assert.ok(ids.indexOf("sub-t3") < ids.indexOf("question-a"));
  assert.equal(byId(render(), "ended-questions"), undefined);
});

test("a folded project heading and a folded heading of the agents say how many questions are inside", async (t) => {
  const { render, world } = await asking(t, [question("a"), question("b")], [agent("t1")], (f) => {
    f.world.shared.set("tsukimori-sidebar.projects", { projects: [{ id: "p", name: "Work" }], assigned: [], folded: ["main"] });
  });
  const counts = () => idsOf(render()).filter((id) => id.startsWith("inside-"));
  assert.deepEqual(counts(), ["inside-project-main"]);
  assert.equal(textOf(byId(render(), "inside-project-main") ?? ""), "? 2");
  fire(byId(render(), "view-waiting"), "on_click", {}, world.cx);
  assert.deepEqual(counts(), []);
  fire(byId(render(), "heading-sec-2"), "on_click", {}, world.cx);
  assert.deepEqual(counts(), ["inside-sec-2"]);
});

test("by priority a session whose question holds up work is among those that need you", async (t) => {
  const { render, world } = await asking(t, [question("a", { address: "t2", blocks: "x" })], [agent("t1"), agent("t2", { status: "idle", tab: "api-t2", pane: "p2" })]);
  fire(byId(render(), "view-waiting"), "on_click", {}, world.cx);
  const ids = idsOf(render());
  assert.ok(ids.indexOf("heading-sec-4") < ids.indexOf("agent-t2") && ids.indexOf("agent-t2") < ids.indexOf("heading-sec-2"));
});
