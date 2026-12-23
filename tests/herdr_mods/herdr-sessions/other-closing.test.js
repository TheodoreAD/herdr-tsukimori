// The question a reply of Codex, Copilot, Antigravity or Cursor closes with. The records are written by hand after the ends of
// real files of 2026-12-23, with invented words.
import assert from "node:assert/strict";
import test from "node:test";
import { otherClosingOf } from "../../../config/herdr-app/mods/herdr-sessions/core/other-closing.js";
import { createClosings, SETTLE_MS } from "../../../config/herdr-app/mods/herdr-sessions/flows/closings.js";
import { memoryFileAccess } from "../support/memory-files.js";
import { createFakeHost } from "./support/fake-host.js";

/** @import { OtherProgram } from "../../../config/herdr-app/mods/herdr-sessions/core/other-programs.js" */

const STAMP = "2026-12-23T12:00:00.000Z";
const AT = Date.UTC(2026, 11, 23, 12);
/** @param {Record<string, unknown>} record */
const line = (record) => JSON.stringify({ timestamp: STAMP, ...record });
/** @param {string} type @param {object} [more] */
const codex = (type, more) => line({ type: "event_msg", payload: { type, ...more } });
/** @param {string} type @param {object} data @param {object} [more] */
const copilot = (type, data, more) => line({ type, id: `r-${type}`, data, ...more });
/** @param {number} step @param {string} type @param {object} [more] */
const gravity = (step, type, more) => JSON.stringify({ step_index: step, type, created_at: STAMP, ...more });

/** @param {string} role @param {object[]} content */
const cursor = (role, content) => JSON.stringify({ role, message: { content } });
/** @param {string} text */
const words = (text) => ({ type: "text", text });
const OVER = JSON.stringify({ type: "turn_ended", status: "success" });

/** @type {Record<OtherProgram, { ended: string[], working: string[], stopped: string[], id: string }>} */
const ENDS = {
  codex: {
    ended: [codex("task_started"), codex("token_count"), codex("task_complete", { turn_id: "u1", last_agent_message: "Done. Merge it?" }), codex("thread_settings_applied")],
    working: [codex("task_complete", { turn_id: "u1", last_agent_message: "Merge it?" }), codex("task_started"), codex("token_count")],
    stopped: [codex("task_complete", { turn_id: "u1", last_agent_message: "Merge it?" }), codex("turn_aborted")],
    id: "u1",
  },
  copilot: {
    ended: [
      copilot("user.message", { content: "go" }),
      copilot("assistant.message", { content: "Done. Merge it?", toolRequests: [] }),
      copilot("assistant.message", { content: "A subagent's words" }, { agentId: "g1" }),
      copilot("assistant.turn_end", {}),
      copilot("session.shutdown", {}),
    ],
    working: [copilot("assistant.message", { content: "Merge it?" }), copilot("user.message", { content: "yes" }), copilot("assistant.turn_start", {})],
    stopped: [copilot("assistant.message", { content: "Shall I?", toolRequests: [{}] }), copilot("tool.execution_start", {})],
    id: "r-assistant.message",
  },
  antigravity: {
    ended: [gravity(1, "USER_INPUT", { content: "go" }), gravity(2, "PLANNER_RESPONSE", { content: "Done. Merge it?" }), gravity(3, "SYSTEM_MESSAGE", { content: "x" })],
    working: [gravity(1, "PLANNER_RESPONSE", { content: "Merge it?" }), gravity(2, "USER_INPUT", { content: "yes" })],
    stopped: [gravity(1, "PLANNER_RESPONSE", { content: "Shall I?", tool_calls: [{}] }), gravity(2, "GENERIC", { content: "ok" })],
    id: `step-2-${STAMP}`,
  },
  cursor: {
    ended: [cursor("user", [words("go")]), cursor("assistant", [words("Done. Merge it?")]), OVER],
    working: [cursor("assistant", [words("Merge it?")]), OVER, cursor("user", [words("yes")])],
    stopped: [cursor("assistant", [words("Shall I?")]), JSON.stringify({ type: "turn_ended", status: "aborted" })],
    id: "reply-15-wl37ko",
  },
};

for (const [program, { ended, working, stopped, id }] of /** @type {[OtherProgram, (typeof ENDS)["codex"]][]} */ (Object.entries(ENDS))) {
  test(`${program}: the reply its last turn ended with, past what is noted after it`, () => {
    assert.deepEqual(otherClosingOf(program, ['{"cut', ...ended]), { id, at: program === "cursor" ? 0 : AT, text: "Done. Merge it?" });
  });

  test(`${program}: none while it works, after it was stopped, or when nothing was said`, () => {
    for (const lines of [working, stopped, []]) assert.equal(otherClosingOf(program, lines), null);
  });
}

test("a resting terminal of another program shows its question, and none once it works again", async () => {
  const session = "11111111-2222-3333-4444-555555555555";
  const path = `/home/test/.copilot/session-state/${session}/events.jsonl`;
  const files = new Map([[path, `${ENDS.copilot.ended.join("\n")}\n`]]);
  const { host } = createFakeHost({ ...memoryFileAccess(files), now: () => AT + SETTLE_MS });
  const closings = createClosings(host);
  const others = new Map([["t2", { program: "copilot", session }]]);

  const asked = await closings.read(new Map(), new Map([["t2", AT]]), others);
  assert.deepEqual([asked.get("t2")?.title, asked.get("t2")?.reply], ["Merge it?", true]);
  assert.equal((await closings.read(new Map(), new Map(), others)).size, 0);
});
