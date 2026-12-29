// Codex's sessions in the panel. The records are written by hand after those of Codex 0.179.0, seen on 2026-12-23,
// with invented words: a session of someone's does not go into this repository.
import assert from "node:assert/strict";
import test from "node:test";
import { apiPrice } from "../../../config/herdr-app/mods/session-panel/core/readers/api-prices.js";
import { readCodex } from "../../../config/herdr-app/mods/session-panel/core/readers/codex.js";
import { createPanelService } from "../../../config/herdr-app/mods/session-panel/flows/service.js";
import { answer, createFakeHost, HOME } from "./support/fake-host.js";

/** @typedef {{ tool: string, kind: string, label: string, desc?: string, failed: boolean, done: boolean, id: string }} ShownCall */
/** @typedef {ShownCall & { agent?: { type: string, model: string, seconds: number, tokens: object, calls: ShownCall[] } }} TurnCall */
/** @typedef {{ prompt: string, reply: string, usd: number, tokens: object, calls: TurnCall[],
 *   files: { path: string, added: number, removed: number }[] }} ShownTurn */
/** @typedef {{ session: string, title: string | null, cwd: string, turns: ShownTurn[], facts: Record<string, unknown> }} Shown */
/** @typedef {{ id: string, input: string, output: string, failed: boolean, done: boolean, diff?: unknown }} Opened */

const NOW = Date.UTC(2026, 11, 23, 12);
/** @param {number} at @param {string} tail @returns {string} a thread's id, which starts with the time it began */
const thread = (at, tail) => {
  const hex = at.toString(16).padStart(12, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8)}-7000-8000-${tail.padStart(12, "0")}`;
};
const ID = thread(NOW, "1");
const CHILD = thread(NOW + 10_000, "2");
/** @param {string} id */
const fileOf = (id) => `${HOME}/.codex/sessions/2026/12/23/rollout-2026-12-23T12-00-00-${id}.jsonl`;

let clock = 0;
/** @param {string} type @param {unknown} payload */
const row = (type, payload) => {
  clock += 1;
  return JSON.stringify({ timestamp: new Date(NOW + clock * 1000).toISOString(), type, payload });
};
/** @param {string} type @param {object} [more] */
const event = (type, more = {}) => row("event_msg", { type, ...more });
/** @param {string} type @param {object} fields */
const item = (type, fields) => {
  const at = NOW + (clock + 1) * 1000;
  return event("item_completed", { item: { type, ...fields }, started_at_ms: at - 500, completed_at_ms: at });
};
/** @param {string} id @param {object} [more] */
const meta = (id, more = {}) => row("session_meta", { id, cwd: "/work", source: "cli", ...more });
/** @param {string} key @param {number} input @param {number} cached */
const used = (key, input, cached) =>
  row("token_usage_record", {
    response_id: key,
    model: "gpt-6-luna",
    usage: { input_tokens: input, cached_input_tokens: cached, cache_write_input_tokens: 0, output_tokens: 10 },
  });
/** @param {string} id @param {string} script @param {object} [more] */
const command = (id, script, more = {}) =>
  item("CommandExecution", {
    id,
    command: ["/bin/bash", "-lc", script],
    parsed_cmd: [{ type: "unknown", cmd: script }],
    status: "completed",
    aggregated_output: "",
    ...more,
  });
/** @param {string} text @param {string} [phase] */
const said = (text, phase = "commentary") => item("AgentMessage", { id: "m", content: [{ type: "Text", text }], phase });
/** @param {string} text */
const asked = (text) => item("UserMessage", { id: `u${clock}`, content: [{ type: "text", text }] });

const SESSION = [
  meta(ID),
  event("task_started", { model_context_window: 200_000 }),
  row("turn_context", { model: "gpt-6-luna", effort: "high", cwd: "/work" }),
  row("response_item", { type: "message", role: "user", content: [{ type: "input_text", text: "Instructions" }] }),
  asked("Change two to TWO"),
  used("r1", 1000, 0),
  event("token_count", { info: { model_context_window: 200_000 }, rate_limits: null }),
  said("I will look first."),
  command("c1", "cat src/a.txt", {
    parsed_cmd: [{ type: "read", cmd: "cat src/a.txt", name: "a.txt", path: "src/a.txt" }],
    aggregated_output: "one\ntwo\n",
  }),
  command("c2", "exit 3", { command: ["C:\\bin\\pwsh.exe", "-Command", "exit 3"], status: "failed", exit_code: 3 }),
  item("FileChange", {
    id: "c3",
    changes: {
      "/work/src/a.txt": { type: "update", unified_diff: "@@ -1,2 +1,2 @@\n one\n-two\n+TWO\n", move_path: null },
      "/work/b.txt": { type: "add", content: "new\n" },
      "/work/old.txt": { type: "delete", content: "gone\n" },
    },
    status: "completed",
    stdout: "Success.",
    stderr: "",
  }),
  item("McpToolCall", {
    id: "c4",
    server: "docs",
    tool: "find",
    arguments: { query: "x" },
    status: "completed",
    result: { content: [{ type: "text", text: "found x" }] },
  }),
  item("Extension", { kind: "web.search", id: "c5", query: "weather", action: { type: "search" }, results: [] }),
  item("CollabAgentToolCall", {
    id: "c6",
    tool: "spawn_agent",
    status: "completed",
    receiver_thread_ids: [CHILD],
    receiver_agents: [{ thread_id: CHILD, agent_nickname: "Heron" }],
    prompt: "Count the lines.\nOnly read.",
    model: "gpt-6-luna",
  }),
  item("CollabAgentToolCall", { id: "c7", tool: "wait", status: "completed", receiver_thread_ids: [CHILD] }),
  used("r2", 5000, 4000),
  said("Done.", "final_answer"),
  event("task_complete", { last_agent_message: "Done." }),
  row("a_record_of_next_year", null),
];
const CHILD_ROWS = [
  meta(CHILD, { parent_thread_id: ID, source: { subagent: {} } }),
  event("task_started"),
  asked("Count the lines."),
  used("r3", 300, 100),
  command("s1", "wc -l src/a.txt", { aggregated_output: "2" }),
  said("It has 2 lines.", "final_answer"),
  event("task_complete"),
];

/** @param {string[]} rows */
const file = (rows) => `${rows.join("\n")}\n`;

/** @param {Record<string, string>} [more] */
function machine(more = {}) {
  return createFakeHost({
    now: NOW + 120_000,
    files: {
      [fileOf(ID)]: file(SESSION),
      [fileOf(CHILD)]: file(CHILD_ROWS),
      [`${HOME}/.codex/session_index.jsonl`]: file([JSON.stringify({ id: ID, thread_name: "Louder two" })]),
      ...more,
    },
    run: (command) => (command === "git" ? answer("# branch.head topic\n") : undefined),
  });
}

/** @param {ReturnType<typeof machine>} [fake] @param {string} [folder] */
const shown = async (fake = machine(), folder = "/work") =>
  /** @type {Shown} */ (
    /** @type {unknown} */ (await createPanelService(fake.host).session({ program: "codex", pid: 7, folder }))
  );

test("a prompt has its calls, its reply and its tokens, with the subagent's", async () => {
  const data = await shown();
  const [turn, ...others] = data.turns;

  assert.equal(others.length, 0);
  assert.deepEqual([data.session, data.title, data.cwd], [ID, "Louder two", "/work"]);
  assert.deepEqual([turn?.prompt, turn?.reply], ["Change two to TWO", "Done."]);
  assert.deepEqual(
    turn?.calls.map((call) => [call.tool, call.kind, call.failed]),
    [
      ["shell", "shell", false],
      ["shell", "shell", true],
      ["apply_patch", "edit", false],
      ["apply_patch", "edit", false],
      ["apply_patch", "edit", false],
      ["mcp__docs__find", "other", false],
      ["web_search", "web", false],
      ["spawn_agent", "agent", false],
    ],
  );
  assert.ok(turn?.calls.every((call) => call.done));
  assert.deepEqual(turn?.files.map((one) => [one.path, one.added, one.removed]).sort(), [
    ["b.txt", 1, 0],
    ["old.txt", 0, 1],
    ["src/a.txt", 1, 1],
  ]);
  assert.deepEqual(turn?.tokens, { in: 1000 + 1000 + 200, write: 0, read: 4100, out: 30 });
  assert.ok(turn && turn.usd > 0);
});

test("a subagent's work, from its own file, is under the call that started it", async () => {
  const call = (await shown()).turns[0]?.calls.find((one) => one.kind === "agent");

  assert.equal(call?.desc || call?.label, "Count the lines.");
  assert.deepEqual([call?.agent?.type, call?.agent?.model], ["Heron", "gpt-6-luna"]);
  assert.deepEqual(call?.agent?.tokens, { in: 200, write: 0, read: 100, out: 10 });
  assert.deepEqual(call?.agent?.calls.map((one) => one.kind), ["shell"]);
});

test("a subagent at work is not done, and is when its file says so", async () => {
  const fake = machine({ [fileOf(CHILD)]: file(CHILD_ROWS.slice(0, 5)) });
  const service = createPanelService(fake.host);
  const last = async () => {
    const data = /** @type {Shown} */ (
      /** @type {unknown} */ (await service.session({ program: "codex", pid: 7, folder: "/work" }))
    );
    return data.turns[0]?.calls.at(-1)?.done;
  };

  assert.equal(await last(), false);
  fake.files.set(fileOf(CHILD), file(CHILD_ROWS));
  assert.equal(await last(), true);
});

test("rows open with what was asked and what came back, a subagent's report and calls too", async () => {
  const service = createPanelService(machine().host);
  const { calls } = /** @type {{ calls: Opened[] }} */ (
    await service.call({ program: "codex", id: ID, call: ["c1", "c2", "c3#3", "c4", "c6", "s1"] })
  );

  assert.deepEqual(
    calls.map((call) => [call.id, call.output, call.failed, call.done]),
    [
      ["c1", "one\ntwo", false, true],
      ["c2", "", true, true],
      ["c3#3", "Success.", false, true],
      ["c4", "found x", false, true],
      ["c6", "It has 2 lines.", false, true],
      ["s1", "2", false, true],
    ],
  );
  assert.deepEqual([calls[0]?.input, calls[1]?.input], ["cat src/a.txt", "exit 3"]);
  assert.deepEqual(calls[2]?.diff, [["-", "gone"]]);
});

test("the header and the bar say the model, the effort and the context", async () => {
  const { facts } = await shown();
  const status = await createPanelService(machine().host).status({
    program: "codex",
    pid: 7,
    folder: "/work",
    askAntigravity: false,
  });

  assert.ok("standing" in status);
  for (const said of [facts, status.standing]) {
    const { model, effort, context, context_used } = said;
    assert.deepEqual([model, effort, context, context_used], ["gpt-6-luna", "high", 5000, 2.5]);
  }
});

test("the bar finds the effort above a long stretch of work", async () => {
  const work = Array.from({ length: 100 }, (_, index) => used(`long${index}`, 6000, 5000));
  const status = await createPanelService(machine({ [fileOf(ID)]: file([...SESSION, ...work]) }).host).status({
    program: "codex",
    pid: 7,
    folder: "/work",
    askAntigravity: false,
  });

  assert.ok("standing" in status);
  assert.deepEqual([status.standing.effort, status.standing.context], ["high", 6000]);
});

test("the session of the folder that had the last prompt is shown, not the one that began last", async () => {
  const later = thread(NOW + 60_000, "3");
  const run = thread(NOW + 80_000, "4");
  const other = thread(NOW + 90_000, "5");
  const more = {
    [fileOf(later)]: file([meta(later), asked("The later one")]),
    [fileOf(run)]: file([meta(run, { source: "exec" }), asked("A command's")]),
    [fileOf(other)]: file([meta(other, { cwd: "/elsewhere" }), asked("Elsewhere")]),
  };
  const history = file([JSON.stringify({ session_id: ID, ts: NOW / 1000 + 100, text: "x" })]);

  assert.equal((await shown(machine(more))).session, later);
  assert.equal((await shown(machine({ ...more, [`${HOME}/.codex/history.jsonl`]: history }))).session, ID);
  assert.equal((await shown(machine(more), "/elsewhere/")).session, other);
});

test("where Herdr still names the folder before, the terminal's title finds the session", async () => {
  const service = createPanelService(machine().host);
  /** @param {string} title */
  const session = async (title) =>
    (await service.session({ program: "codex", pid: 7, folder: "/before", title })).session;

  assert.equal(await session("⠋ work"), ID);
  assert.equal(await session("work"), ID);
  assert.equal(await session("workshop"), undefined);
});

test("a folder without a Codex session says so", async () => {
  assert.deepEqual(await shown(machine(), "/nowhere"), { error: "no running Codex session under that process" });
});

test("a call over 272,000 tokens costs twice as much, and an unknown model nothing", () => {
  const tokens = { in: 100_000, write: 0, read: 0, out: 10_000 };

  assert.equal(apiPrice("gpt-6.2-sol", tokens).toFixed(4), "0.3000");
  assert.equal(apiPrice("gpt-6.2-sol", { ...tokens, in: 300_000 }).toFixed(4), "1.3500");
  assert.equal(apiPrice("gpt-9-moon", tokens), 0);
});

test("a command's row has the script, however the shell was started", () => {
  const said = (/** @type {string[]} */ argv) => {
    const [call] = readCodex(JSON.parse(command("c", "", { command: argv })), {});
    return call?.kind === "call" ? [call.like, call.args.command] : undefined;
  };
  const pwsh = "C:\\bin\\pwsh.exe";

  assert.deepEqual(said([pwsh, "-NoProfile", "-Command", "git status"]), ["PowerShell", "git status"]);
  assert.deepEqual(said([pwsh, "-Command", "git status"]), ["PowerShell", "git status"]);
  assert.deepEqual(said(["/bin/bash", "-lc", "git status"]), ["Bash", "git status"]);
  assert.deepEqual(said(["git", "log", "-n", "1"]), ["Bash", "git log -n 1"]);
});