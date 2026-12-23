// The status bar as it is drawn and pressed: the mod's own main.js with stand-ins for Herdr, over a machine
// in memory in the place of host.js. What it reads and starts is written down, so that it is seen to open no
// transcript.
import assert from "node:assert/strict";
import test from "node:test";
import { answer, createFakeHost, HOME } from "./support/fake-host.js";
import { byId, createCx, fire, loadMod, textOf } from "./support/view-world.js";

const NOW = 1_766_138_400_000;
const SAVED = `${HOME}/.cache/claude-status/s1.json`;

/** The machine the mod's host.js is swapped for: Claude Code's session s1 under the shell 7, and git. */
function machine() {
  return createFakeHost({
    now: NOW,
    files: {
      [`${HOME}/.cache/copilot/copilot-user-cache.json`]: JSON.stringify({
        copilotUserCache: {
          a: {
            retrievedAt: new Date(NOW - 3_700_000).toISOString(),
            response: {
              quota_reset_date_utc: new Date(NOW + 9 * 86_400_000).toISOString(),
              quota_snapshots: { chat: { percent_remaining: 75, has_quota: true } },
            },
          },
        },
      }),
      "/work/.venv/pyvenv.cfg": "version_info = 3.14.1\n",
      [`${HOME}/.claude/projects/w/s1.jsonl`]: "never to be read\n",
      [`${HOME}/.claude/sessions/50.json`]: JSON.stringify({ pid: 50, sessionId: "s1", cwd: "/work" }),
      [SAVED]: JSON.stringify({
        cwd: "/work",
        model: { id: "claude-opus-5-6" },
        effort: { level: "high" },
        context_window: { total_input_tokens: 120_000, used_percentage: 12 },
        rate_limits: {
          five_hour: { used_percentage: 85, resets_at: NOW / 1000 + 7500 },
          seven_day: { used_percentage: 20, resets_at: NOW / 1000 + 200_000 },
        },
      }),
    },
    parents: new Map([[50, 7]]),
    run: (command) => (command === "git" ? answer("# branch.head topic\n1 changed\n") : undefined),
  });
}

/**
 * @param {import("node:test").TestContext} t
 * @param {Record<string, unknown> & { machine?: ReturnType<typeof machine> }} [seed] over the world's own
 */
async function bar(t, { machine: files = machine(), ...seed } = {}) {
  const fake = {
    machine: files,
    /** @type {unknown[][]} */
    ran: [],
    /** @type {string[]} */
    warnings: [],
    host: { recall: () => null, keep: () => {} },
    world: {
      now: NOW,
      visible: true,
      props: { view: "status" },
      layout: null,
      agents: [{ address: "t1", status: "working", program: { key: "claude" }, space: "s", tab: "a", pane: "p1" }],
      focused: { terminal: "t1", cwd: "/opened" },
      terminals: [{ address: "t1", pid: 7 }],
      panes: /** @type {unknown[]} */ ([]),
      spaces: [],
      shared: new Map(),
      ...seed,
    },
  };
  const Mod = await loadMod(t, fake);
  const view = new Mod();
  const world = createCx();
  view.init(undefined, world.cx);
  const settle = () => Promise.all(world.tasks);
  await settle();
  const render = () => view.render(world.cx).node;
  /** @param {number} width */
  const resize = (width) => {
    fire(byId(render(), "status-bar"), "on_size_change", { width, height: 28 }, world.cx);
    return render();
  };
  /** Lets the time pass and the timer fire. */
  const tick = async (/** @type {number} */ ms) => {
    fake.world.now += ms;
    for (const timer of world.timers) timer.body(world.cx);
    await settle();
  };
  return { fake, world, render, resize, tick, settle };
}

test("the bar says how the session stands and how much is left, and opens no transcript", async (t) => {
  const { fake, render } = await bar(t);
  const tree = render();

  assert.match(textOf(byId(tree, "st-git") ?? ""), /topic/u);
  assert.match(textOf(byId(tree, "st-toolchains") ?? ""), /3\.14/u);
  assert.match(textOf(byId(tree, "st-model") ?? ""), /opus-5-6.*high/u);
  assert.match(textOf(byId(tree, "st-context") ?? ""), /120 ?k/u);
  assert.equal(
    byId(tree, "claude-five_hour")?.tooltip,
    "Claude: 15% of the 5 hour limit is left; it resets in 2h05m",
  );
  assert.equal(byId(tree, "st-need"), undefined);
  assert.deepEqual(
    fake.machine.reads.filter((what) => /jsonl|projects/u.test(what)),
    [],
  );
});

test("a narrow bar drops the toolchains and keeps the branch and the limits", async (t) => {
  const { resize } = await bar(t);

  const narrow = resize(400);

  assert.equal(byId(narrow, "st-toolchains"), undefined);
  assert.ok(byId(narrow, "st-git"));
  assert.ok(byId(narrow, "claude-five_hour"));
});

test("a narrow bar keeps the limits of the program in front, and a wide one shows them all in one order", async (t) => {
  const { fake, render, resize } = await bar(t, {
    agents: [{ address: "t1", status: "working", program: { key: "copilot" }, space: "s", tab: "a", pane: "p1" }],
  });
  const wide = render();

  assert.ok(byId(wide, "limits-claude") && byId(wide, "limits-copilot"));
  assert.match(byId(wide, "copilot-month")?.tooltip ?? "", /^Copilot: 75% of the monthly limit is left, as it said 1h/u);
  const narrow = resize(210);
  assert.ok(byId(narrow, "limits-copilot"));
  assert.equal(byId(narrow, "limits-claude"), undefined);
  assert.deepEqual(fake.warnings, []);
});

test("need you goes to the next waiting session, round the list in the sidebar's order", async (t) => {
  const { fake, world, render } = await bar(t, {
    agents: [
      { address: "t1", status: "blocked", program: { key: "claude" }, space: "s1", tab: "a1", pane: "p1" },
      { address: "t2", status: "idle", program: { key: "claude" }, space: "s2", tab: "a2", pane: "p2" },
    ],
    shared: new Map([
      ["tsukimori.questions", [{ address: "t2" }]],
      ["tsukimori-sidebar.agent-order", ["t2", "t1"]],
    ]),
  });

  assert.match(textOf(byId(render(), "st-need") ?? ""), /2 need you/u);
  fire(byId(render(), "st-need"), "on_click", {}, world.cx); // from t1, the last of the order
  assert.deepEqual(fake.ran.at(-1), ["pane.focus", { pane: "p2" }]);
  fake.world.focused = { terminal: "t2", cwd: "/opened" };
  fire(byId(render(), "st-need"), "on_click", {}, world.cx);
  assert.deepEqual(fake.ran.at(-1), ["pane.focus", { pane: "p1" }]);
});

test("a changed focus shows what was last known at once, and nothing is read while the window is hidden", async (t) => {
  const { fake, render, tick } = await bar(t);
  const reads = () => fake.machine.runs.filter(([command]) => command === "git").length;

  fake.world.focused = { terminal: "t2", cwd: "/other" };
  fake.world.terminals.push({ address: "t2", pid: 8 });
  assert.equal(byId(render(), "st-git"), undefined);
  await tick(500);
  assert.ok(byId(render(), "st-git"));
  assert.equal(byId(render(), "st-model"), undefined); // no agent there
  fake.world.focused = { terminal: "t1", cwd: "/opened" };
  assert.ok(byId(render(), "st-model")); // before anything is read again

  fake.world.visible = false;
  const before = reads();
  await tick(60_000);
  assert.equal(reads(), before);
});

test("a terminal on another machine shows its machine and Herdr's branch, and git is not asked", async (t) => {
  const { fake, render } = await bar(t, {
    props: { view: "status", askAntigravity: false },
    agents: [],
    focused: { terminal: "box/t3", cwd: "/far" },
    panes: [{ terminal: "box/t3", branch: "remote-branch" }],
  });
  const tree = render();

  assert.equal(textOf(byId(tree, "st-machine") ?? ""), "box");
  assert.match(textOf(byId(tree, "st-git") ?? ""), /remote-branch/u);
  assert.equal(byId(tree, "st-model"), undefined);
  assert.deepEqual(fake.machine.runs, []);
});

test("the bar tells what the agents of the other programs here run on, and only of a change", async (t) => {
  const folder = `${HOME}/.copilot/session-state/11111111-2222-3333-4444-555555555555`;
  const files = machine();
  files.files.set(`${folder}/inuse.60.lock`, "60");
  files.files.set(`${folder}/workspace.yaml`, "cwd: /work\n");
  files.files.set(
    `${folder}/events.jsonl`,
    `${JSON.stringify({ type: "session.usage_record", id: "a", data: { usage: { model: "gpt-6-luna", reasoningEffort: "medium" } } })}\n`,
  );
  const agent = { status: "working", title: "", seq: 1, space: "s", tab: "a", pane: "p" };
  const { fake, tick } = await bar(t, {
    agents: [
      { ...agent, address: "t1", program: { key: "claude" } },
      { ...agent, address: "t2", program: { key: "copilot" } },
      { ...agent, address: "box/t3", program: { key: "copilot" } },
    ],
    terminals: [{ address: "t1", pid: 7 }, { address: "t2", pid: 60 }, { address: "box/t3", pid: 60 }],
    machine: files,
  });
  const told = { t2: { model: "gpt-6-luna", effort: "medium", step: "small" } };
  assert.deepEqual(fake.world.shared.get("tsukimori.other-models"), told);
  const first = fake.world.shared.get("tsukimori.other-models");
  await tick(5_000);
  assert.equal(fake.world.shared.get("tsukimori.other-models"), first);
  assert.deepEqual(fake.warnings, []);
});
