// Copilot's sessions in the panel. The records are written by hand after those of Copilot CLI 1.0.129, seen on
// 2026-12-23, with invented words: a session of someone's does not go into this repository.
import assert from "node:assert/strict";
import test from "node:test";
import { agentPatch, unifiedRows } from "../../../config/herdr-app/mods/session-panel/core/patch.js";
import { workspaceFields } from "../../../config/herdr-app/mods/session-panel/shared/copilot-sessions.js";
import { readCopilot } from "../../../config/herdr-app/mods/session-panel/core/readers/copilot.js";
import { createPanelService } from "../../../config/herdr-app/mods/session-panel/flows/service.js";
import { answer, createFakeHost, HOME } from "./support/fake-host.js";

/** @typedef {{ tool: string, kind: string, label: string, failed: boolean, done: boolean }} ShownCall */
/** @typedef {ShownCall & { agent?: { type: string, model: string, calls: ShownCall[] } }} TurnCall */
/** @typedef {{ prompt: string, reply: string, usd: number, tokens: object, calls: TurnCall[],
 *   files: { path: string, added: number, removed: number }[] }} ShownTurn */
/** @typedef {{ title: string, cwd: string, turns: ShownTurn[], facts: Record<string, unknown> }} Shown */
/** @typedef {{ id: string, input: string, output: string, failed: boolean, done: boolean, diff?: unknown }} Opened */

const NOW = Date.UTC(2026, 11, 23, 12);
const ID = "11111111-2222-3333-4444-555555555555";
const FOLDER = `${HOME}/.copilot/session-state/${ID}`;
const PATCH = `*** Begin Patch
*** Update File: src/a.txt
@@
 one
-two
+TWO
*** Add File: b.txt
+new
*** End Patch
`;

let clock = 0;
/** @param {string} type @param {unknown} data @param {string} [agentId] */
const row = (type, data, agentId) => {
  clock += 1;
  const timestamp = new Date(NOW + clock * 1000).toISOString();
  return JSON.stringify({ type, data, id: `r${clock}`, timestamp, parentId: null, ...(agentId ? { agentId } : {}) });
};
/** @param {string} id @param {string} toolName @param {unknown} given @param {string} [agentId] */
const start = (id, toolName, given, agentId) =>
  row("tool.execution_start", { toolCallId: id, toolName, arguments: given }, agentId);
/** @param {string} id @param {unknown} data @param {string} [agentId] */
const end = (id, data, agentId) => row("tool.execution_complete", { toolCallId: id, ...Object(data) }, agentId);
/** @param {string} content */
const ok = (content) => ({ success: true, result: { content } });
/** @param {number} input @param {number} read @param {string} [agentId] */
const usage = (input, read, agentId) =>
  row(
    "session.usage_record",
    {
      usage: {
        model: "gpt-6-luna",
        reasoningEffort: "medium",
        inputTokens: input,
        cacheReadTokens: read,
        cacheWriteTokens: 100,
        outputTokens: 20,
        maxPromptTokens: 200_000,
        cacheExpiresAt: new Date(NOW + 1_800_000).toISOString(),
        copilotUsage: { totalNanoAiu: 500_000_000 },
      },
    },
    agentId,
  );

const SESSION = [
  row("session.start", { sessionId: ID, context: { cwd: "/work" } }),
  row("user.message", { content: "Change two to TWO" }),
  usage(1000, 700),
  row("assistant.message", { content: "", toolRequests: [{}] }),
  start("c1", "powershell", { command: "exit 3", description: "Fail" }),
  end("c1", ok("\n<shellId: 1 completed with exit code 3>")),
  start("c2", "bash", { command: "ls", description: "List" }),
  end("c2", ok("a.txt\n<shellId: 0 completed with exit code 0>")),
  start("c3", "apply_patch", PATCH),
  end("c3", ok("Added 1 file(s): b.txt")),
  start("c4", "view", { path: "/work/src/a.txt" }),
  end("c4", ok("one\nTWO\n")),
  start("c5", "task", { description: "Count lines", prompt: "How many lines?", agent_type: "explore" }),
  row("subagent.started", { toolCallId: "c5", agentName: "explore", agentType: "explore", model: "gpt-6-luna" }, "g1"),
  row("user.message", { content: "How many lines?", source: `agent-${ID}` }, "g1"),
  usage(400, 100, "g1"),
  start("s1", "rg", { pattern: "one", path: "src" }, "g1"),
  end("s1", ok("src/a.txt:one"), "g1"),
  row("assistant.message", { content: "2" }, "g1"),
  row("subagent.completed", { toolCallId: "c5", agentName: "explore" }, "g1"),
  end("c5", ok("2")),
  start("c6", "some_new_tool", { query: "what" }),
  end("c6", { success: false, error: { message: "no such thing" } }),
  usage(2000, 1500),
  row("assistant.message", { content: "Done." }),
  row("user.message", { content: "", source: "autopilot" }),
  row("a.record.of.next.year", null),
];

/** @param {string[]} [rows] @param {Record<string, string>} [more] */
function machine(rows = SESSION, more = {}) {
  return createFakeHost({
    now: NOW + 120_000,
    files: {
      [`${FOLDER}/events.jsonl`]: `${rows.join("\n")}\n`,
      [`${FOLDER}/inuse.50.lock`]: "50",
      [`${FOLDER}/workspace.yaml`]: `id: ${ID}\ncwd: /work\nname: 'It''s a name'\nupdated_at: 2026-12-23T12:00:00.000Z\n`,
      ...more,
    },
    parents: new Map([
      [50, 49],
      [49, 7],
    ]),
    run: (command) => (command === "git" ? answer("# branch.head topic\n") : undefined),
  });
}

/** @param {ReturnType<typeof machine>} [fake] */
const shown = async (fake = machine()) =>
  /** @type {Shown} */ (
    /** @type {unknown} */ (await createPanelService(fake.host).session({ program: "copilot", pid: 7 }))
  );

test("a prompt has its calls, its reply and what it cost, with the subagent's", async () => {
  const data = await shown();
  const [turn, ...others] = data.turns;

  assert.equal(others.length, 0); // what it told itself is no prompt
  assert.deepEqual([data.title, data.cwd, turn?.prompt, turn?.reply], ["It's a name", "/work", "Change two to TWO", "Done."]);
  assert.deepEqual(
    turn?.calls.map((call) => [call.tool, call.kind, call.label, call.failed]),
    [
      ["powershell", "shell", "exit 3", true],
      ["bash", "shell", "ls", false],
      ["apply_patch", "edit", "src/a.txt", false],
      ["apply_patch", "edit", "b.txt", false],
      ["view", "read", "src/a.txt", false],
      ["task", "agent", "Count lines", false],
      ["some_new_tool", "other", "some_new_tool  what", true],
    ],
  );
  assert.ok(turn?.calls.every((call) => call.done));
  assert.deepEqual(
    turn?.files.map((file) => [file.path, file.added, file.removed]),
    [
      ["src/a.txt", 1, 1],
      ["b.txt", 1, 0],
    ],
  );
  assert.deepEqual(turn?.tokens, { in: 200 + 400 + 200, write: 300, read: 2300, out: 60 });
  assert.equal(turn?.usd, 0.015); // half a cent for each of three calls
});

test("a subagent's work is under the call that started it", async () => {
  const agent = (await shown()).turns[0]?.calls.find((call) => call.kind === "agent")?.agent;

  assert.deepEqual([agent?.type, agent?.model, agent?.calls.length], ["explore", "gpt-6-luna", 1]);
  assert.deepEqual([agent?.calls[0]?.kind, agent?.calls[0]?.label], ["search", "one  in src"]);
});

test("a subagent at work is not done", async () => {
  const upTo = SESSION.findIndex((line) => line.includes("subagent.completed"));
  const call = (await shown(machine(SESSION.slice(0, upTo)))).turns[0]?.calls.at(-1);

  assert.deepEqual([call?.kind, call?.done], ["agent", false]);
});

test("the header says the model, the context and when the cache ends", async () => {
  const { facts } = await shown();

  assert.deepEqual([facts.model, facts.effort, facts.context, facts.context_used], ["gpt-6-luna", "medium", 2000, 1]);
  assert.equal(facts.cache_expires, NOW / 1000 + 1800);
  assert.equal(facts.branch, "topic");
});

test("rows open with what was asked and what came back, a subagent's too", async () => {
  const service = createPanelService(machine().host);
  const { calls } = /** @type {{ calls: Opened[] }} */ (
    await service.call({ program: "copilot", id: ID, call: ["c1", "c3#2", "s1", "c6"] })
  );

  assert.deepEqual(
    calls.map((call) => [call.id, call.input, call.output, call.failed, call.done]),
    [
      ["c1", "exit 3", "\n<shellId: 1 completed with exit code 3>", true, true],
      ["c3#2", "", "Added 1 file(s): b.txt", false, true],
      ["s1", "pattern: one\npath: src", "src/a.txt:one", false, true],
      ["c6", "query: what", "no such thing", true, true],
    ],
  );
  assert.deepEqual(calls[1]?.diff, [["+", "new"]]);
});

test("the bar says how the session stands from the end of its file", async () => {
  const fake = machine();
  const status = await createPanelService(fake.host).status({
    program: "copilot",
    pid: 7,
    folder: "/opened",
    askAntigravity: false,
  });

  assert.ok("standing" in status);
  const { model, effort, context, context_used, branch } = status.standing;
  assert.deepEqual([model, effort, context, context_used, branch], ["gpt-6-luna", "medium", 2000, 1, "topic"]);
});

test("of two sessions one process holds, the one gone on with last is shown", async () => {
  const other = `${HOME}/.copilot/session-state/99999999-2222-3333-4444-555555555555`;
  const fake = machine(SESSION, {
    [`${other}/events.jsonl`]: `${row("user.message", { content: "The later one" })}\n`,
    [`${other}/inuse.50.lock`]: "50",
    [`${other}/workspace.yaml`]: "name: Later\nupdated_at: 2026-12-23T13:00:00.000Z\n",
  });

  assert.equal((await shown(fake)).turns[0]?.prompt, "The later one");
});

test("a Copilot of another terminal is not this one's, and a program without a reader says so", async () => {
  const service = createPanelService(machine().host);

  assert.deepEqual(await service.session({ program: "copilot", pid: 8 }), {
    error: "no running Copilot session under that process",
  });
  assert.deepEqual(await service.session({ program: "amp", pid: 7 }), {
    error: "The panel cannot read the sessions of amp.",
  });
});

test("a new session without a prompt has no file yet", async () => {
  const fake = machine();
  fake.files.delete(`${FOLDER}/events.jsonl`);

  assert.deepEqual(await createPanelService(fake.host).session({ program: "copilot", pid: 7 }), {
    error: "transcript not found",
  });
});

test("a patch is read file by file, and a unified diff without its header", () => {
  const moved = agentPatch("*** Begin Patch\n*** Update File: a\n*** Move to: c\n@@ f\n-x\n@@\n+y\n*** Delete File: d\n*** End Patch");

  assert.deepEqual(moved, [
    { path: "c", rows: [["-", "x"], ["@", ""], ["+", "y"]] },
    { path: "d", rows: [] },
  ]);
  assert.deepEqual(unifiedRows("--- a\n+++ b\n@@ -1 +1 @@\n-x\n+y\n\\ No newline at end of file\n@@ -9 +9 @@\n z\n"), [
    ["-", "x"],
    ["+", "y"],
    ["@", ""],
    [" ", "z"],
  ]);
});

test("the names in a workspace file are read with and without quotes", () => {
  assert.deepEqual(workspaceFields('name: "a\\"b"\ncwd: C:\\x y\nlist:\n  - 1\n'), { name: 'a"b', cwd: "C:\\x y", list: "" });
  assert.deepEqual(workspaceFields(null), {});
});

test("a question to the person has its words, which 1.0.129 calls a message", () => {
  const asked = JSON.parse(start("q1", "ask_user", { message: "Which file next?", requestedSchema: {} }));
  const [call] = readCopilot(asked, {});

  assert.deepEqual(call?.kind === "call" && call.args, { questions: [{ question: "Which file next?" }] });
});
