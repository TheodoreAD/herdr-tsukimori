// Antigravity's conversations in the panel. The steps are written by hand after those of a conversation of
// 2026-12-21, with invented words: a session of someone's does not go into this repository.
import assert from "node:assert/strict";
import test from "node:test";
import { readAntigravity } from "../../../config/herdr-app/mods/session-panel/core/readers/antigravity.js";
import { createPanelService } from "../../../config/herdr-app/mods/session-panel/flows/service.js";
import { answer, createFakeHost, HOME } from "./support/fake-host.js";

/** @typedef {{ id: string, tool: string, kind: string, label: string, failed: boolean, done: boolean }} ShownCall */
/** @typedef {{ prompt: string, reply: string, usd: number, tokens: object, calls: ShownCall[],
 *   files: { path: string, added: number, removed: number }[] }} ShownTurn */
/** @typedef {{ session: string, title: string | null, cwd: string, turns: ShownTurn[], facts: Record<string, unknown> }} Shown */
/** @typedef {{ id: string, input: string, output: string, failed: boolean, done: boolean, diff?: unknown }} Opened */

const NOW = Date.UTC(2026, 11, 23, 12);
const ROOT = `${HOME}/.gemini/antigravity-cli`;
const ID = "11111111-2222-3333-4444-555555555555";
const TIMES = "Created At: 2026-12-23T12:00:00Z\nCompleted At: 2026-12-23T12:00:01Z\n";

/** @param {number} step @param {string} type @param {object} more */
const row = (step, type, more) =>
  JSON.stringify({ step_index: step, type, created_at: new Date(NOW + step * 1000).toISOString(), ...more });
/** @param {number} step @param {{ name: string, args: object }[]} calls @param {string} [content] */
const model = (step, calls, content) =>
  row(step, "PLANNER_RESPONSE", {
    model: "gemini-helium-high",
    input_tokens: 1000,
    cache_read_tokens: 3000,
    output_tokens: 100,
    tool_calls: calls,
    ...(content ? { content } : {}),
  });
/** @param {number} step @param {string} content @param {number} [exit_code] */
const back = (step, content, exit_code) =>
  row(step, "GENERIC", { status: "DONE", content: `${TIMES}${content}`, ...(exit_code === undefined ? {} : { exit_code }) });

const STEPS = [
  row(0, "USER_INPUT", {
    content: "<USER_REQUEST>\nChange two to TWO\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\nA note.\n</ADDITIONAL_METADATA>",
  }),
  model(1, [
    { name: "run_command", args: { CommandLine: "Get-ChildItem", toolSummary: "List files" } },
    { name: "read_file", args: { Path: "/work/a.txt", StartLine: 1, EndLine: 9 } },
  ]),
  back(2, "Command exited with code 1", 1),
  back(3, "one\ntwo"),
  row(4, "SYSTEM_MESSAGE", { content: "A note of the program's." }),
  model(5, [
    { name: "edit_file", args: { Path: "/work/a.txt", Target: "two", Replacement: "TWO" } },
    {
      name: "edit_file",
      args: {
        Path: "/work/b.txt",
        Edits: [
          { Target: "x", Replacement: "y" },
          { Target: "z", Replacement: "z\nmore" },
        ],
      },
    },
    { name: "search_web", args: { query: "weather" } },
    { name: "tool_of_next_year", args: { thing: 1 } },
  ]),
  back(6, "Made 1 replacement"),
  back(7, "Applied 2 edits"),
  back(8, "Sunny"),
];
const END = [back(9, "Fine"), model(10, [], "Done.")];

/** @param {string[]} [steps] @param {Record<string, string>} [more] */
function machine(steps = [...STEPS, ...END], more = {}) {
  return createFakeHost({
    now: NOW + 120_000,
    files: {
      [`${ROOT}/brain/${ID}/.system_generated/logs/transcript_full.jsonl`]: `${steps.join("\n")}\n`,
      [`${ROOT}/log/cli-20261223_115900.log`]: `x] Starting language server process with pid 50\nx] Created conversation ${ID} (backend)\n`,
      [`${ROOT}/log/cli-20261223_115930.log`]: "x] Starting language server process with pid 51\n",
      [`${ROOT}/history.jsonl`]: `${JSON.stringify({ display: "x", workspace: "/work", conversationId: ID })}\n`,
      ...more,
    },
    parents: new Map([
      [50, 7],
      [49, 8],
    ]),
    run: (command) => (command === "git" ? answer("# branch.head topic\n") : undefined),
  });
}

/** @param {ReturnType<typeof machine>} [fake] */
const shown = async (fake = machine()) =>
  /** @type {Shown} */ (
    /** @type {unknown} */ (await createPanelService(fake.host).session({ program: "antigravity", pid: 7 }))
  );

test("a prompt has its calls, its reply and its tokens", async () => {
  const data = await shown();
  const [turn, ...others] = data.turns;

  assert.equal(others.length, 0);
  assert.deepEqual([data.session, data.title, data.cwd], [ID, "Change two to TWO", "/work"]);
  assert.deepEqual([turn?.prompt, turn?.reply], ["Change two to TWO", "Done."]);
  assert.deepEqual(
    turn?.calls.map((call) => [call.tool, call.kind, call.failed, call.done]),
    [
      ["run_command", "shell", true, true],
      ["read_file", "read", false, true],
      ["edit_file", "edit", false, true],
      ["edit_file", "edit", false, true],
      ["search_web", "web", false, true],
      ["tool_of_next_year", "other", false, true],
    ],
  );
  assert.deepEqual(
    turn?.files.map((file) => [file.path, file.added, file.removed]).sort(),
    [
      ["a.txt", 1, 1],
      ["b.txt", 2, 1],
    ],
  );
  assert.deepEqual(turn?.tokens, { in: 3000, write: 0, read: 9000, out: 300 });
  assert.ok(turn && turn.usd > 0);
});

test("a call without its result yet is still running", async () => {
  const calls = (await shown(machine(STEPS))).turns[0]?.calls;

  assert.deepEqual([calls?.at(-2)?.done, calls?.at(-1)?.done], [true, false]);
});

test("the header and the bar say the model, the effort and the context", async () => {
  const { facts } = await shown();
  const status = await createPanelService(machine().host).status({
    program: "antigravity",
    pid: 7,
    folder: "/opened",
    askAntigravity: false,
  });

  assert.ok("standing" in status);
  for (const said of [facts, status.standing])
    assert.deepEqual([said.model, said.effort, said.context, said.branch], ["gemini-helium", "high", 4000, "topic"]);
});

test("rows open with what was asked and what came back", async () => {
  const service = createPanelService(machine().host);
  const { calls } = /** @type {{ calls: Opened[] }} */ (
    await service.call({ program: "antigravity", id: ID, call: ["step-1.1", "step-1.2", "step-5.2"] })
  );

  assert.deepEqual(
    calls.map((call) => [call.id, call.output, call.failed, call.done]),
    [
      ["step-1.1", "Command exited with code 1", true, true],
      ["step-1.2", "one\ntwo", false, true],
      ["step-5.2", "Applied 2 edits", false, true],
    ],
  );
  assert.equal(calls[0]?.input, "Get-ChildItem");
  assert.ok(Array.isArray(calls[2]?.diff) && calls[2].diff.length > 0);
});

test("the conversation is the last one the terminal's own process wrote to", async () => {
  const later = "99999999-2222-3333-4444-555555555555";
  const log = `x] Starting language server process with pid 50\nx] Created conversation ${ID} (b)\nx] Sending user message to conversation ${later} (items=1)\n`;
  const fake = machine(undefined, {
    [`${ROOT}/log/cli-20261223_115900.log`]: log,
    [`${ROOT}/brain/${later}/.system_generated/logs/transcript_full.jsonl`]: `${row(0, "USER_INPUT", { content: "Later" })}\n`,
  });

  assert.equal((await shown(fake)).session, later);
  assert.deepEqual(await createPanelService(fake.host).session({ program: "antigravity", pid: 8 }), {
    error: "no running Antigravity session under that process",
  });
});

test("a written file is an edit, and a subagent's start says what it was asked", () => {
  const events = readAntigravity(
    JSON.parse(
      model(1, [
        { name: "write_file", args: { Path: "/work/b.txt", Content: "new\n", Overwrite: true } },
        { name: "invoke_subagent", args: { Role: "Auditor", Prompt: "Count the files.", TypeName: "research" } },
      ]),
    ),
    {},
  );
  const calls = events.flatMap((event) => (event.kind === "call" ? [[event.like, event.args]] : []));

  assert.deepEqual(calls, [
    ["Write", { file_path: "/work/b.txt", content: "new\n" }],
    ["Agent", { description: "Auditor", prompt: "Count the files.", subagent_type: "research" }],
  ]);
});
