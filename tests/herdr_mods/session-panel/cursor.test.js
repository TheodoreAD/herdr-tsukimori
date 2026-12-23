// Cursor's chats in the panel. The records are written by hand after those of its command line program 2026.12.15, seen
// on 2026-12-23, with invented words.
import assert from "node:assert/strict";
import test from "node:test";
import { readCursor } from "../../../config/herdr-app/mods/session-panel/core/readers/cursor.js";
import { createPanelService } from "../../../config/herdr-app/mods/session-panel/flows/service.js";
import { answer, createFakeHost, HOME } from "./support/fake-host.js";

const ID = "11111111-2222-3333-4444-555555555555";
const NOTES = `${HOME}/.local/state/herdr-tsukimori/cursor`;
const FILE = `${HOME}/.cursor/projects/work-tide/agent-transcripts/${ID}/${ID}.jsonl`;

/** @param {string} role @param {object[]} content */
const said = (role, ...content) => JSON.stringify({ role, message: { content } });
/** @param {string} text */
const words = (text) => ({ type: "text", text });
/** @param {string} name @param {object} input */
const use = (name, input) => ({ type: "tool_use", name, input });
/** @param {string} when @param {string} text */
const typed = (when, text) =>
  said("user", words(`<timestamp>${when}</timestamp>\n<user_query>\n${text}\n</user_query>`));
const OVER = JSON.stringify({ type: "turn_ended", status: "success" });

const CHAT = [
  typed("Wednesday, Dec 23, 2026, 8:11 PM (UTC+2)", "Name the unit of height"),
  said("assistant", words("Reading it."), use("Read", { path: "/work/tide.py" })),
  said(
    "assistant",
    use("StrReplace", { path: "/work/tide.py", old_string: "height", new_string: "height_m" }),
    use("Shell", { command: "python tide.py", description: "Run it" }),
  ),
  said("assistant", words("It is metres now.")),
  OVER,
  typed("Wednesday, Dec 23, 2026, 8:20 PM (UTC+2)", "Thanks"),
  said("assistant", use("SomethingNew", { what: 1 })),
];

/** @param {string[]} lines */
const files = (lines) => ({
  [FILE]: `${lines.join("\n")}\n`,
  [`${NOTES}/running/70.json`]: JSON.stringify({ chat: ID, at: 1 }),
  [`${NOTES}/chats/${ID}.json`]: JSON.stringify({ chat: ID, folder: "/work", transcript: FILE }),
});

/** @param {string[]} lines */
const events = (lines) => {
  const carry = {};
  return lines.flatMap((line) => readCursor(JSON.parse(line), carry));
};

test("a prompt is what was typed, at the minute it was sent", () => {
  assert.deepEqual(events(CHAT.slice(0, 1)), [
    { kind: "prompt", at: Date.UTC(2026, 11, 23, 18, 11) / 1000, id: "step-1", text: "Name the unit of height" },
  ]);
});

for (const [when, expected] of /** @type {const} */ ([
  ["Friday, Jan 1, 2027, 12:05 AM (UTC)", Date.UTC(2027, 0, 1, 0, 5) / 1000],
  ["Friday, Jan 1, 2027, 12:05 PM (UTC-3:30)", Date.UTC(2027, 0, 1, 15, 35) / 1000],
  ["Friday, Jan 1, 2027, 9:00 AM (UTC+5:30)", Date.UTC(2027, 0, 1, 3, 30) / 1000],
  ["yesterday", null],
])) {
  test(`the time in "${when}"`, () => {
    assert.equal(events([typed(when, "go")])[0]?.at, expected);
  });
}

test("a call is over once the record after it is there, and runs until then", () => {
  const calls = events(CHAT).filter((event) => event.kind === "call");
  const over = events(CHAT).flatMap((event) => (event.kind === "result" ? [event.id] : []));
  assert.deepEqual(
    calls.map((call) => [call.tool, call.like, over.includes(call.id)]),
    [
      ["Read", "Read", true],
      ["StrReplace", "Edit", true],
      ["Shell", "Bash", true],
      ["SomethingNew", "SomethingNew", false],
    ],
  );
});

test("the panel shows a terminal's chat, and opens a call from it", async () => {
  const fake = createFakeHost({ files: files(CHAT), parents: new Map([[70, 7]]), run: () => answer("") });
  const service = createPanelService(fake.host);
  const shown = /** @type {any} */ (await service.session({ program: "cursor", pid: 7 }));

  assert.equal(shown.error, undefined);
  assert.deepEqual(
    shown.turns.map((/** @type {any} */ turn) => [turn.prompt, turn.reply]),
    [["Thanks", ""], ["Name the unit of height", "It is metres now."]],
  );
  const { calls } = /** @type {any} */ (await service.call({ program: "cursor", id: ID, call: ["step-3-0", "step-3-1"] }));
  assert.deepEqual(calls.map((/** @type {any} */ call) => call.id), ["step-3-0", "step-3-1"]);
  assert.match(calls[1].input, /python tide\.py/u);
});

test("a Cursor with no hook is said to have no chat", async () => {
  const fake = createFakeHost({ files: { [FILE]: "" }, parents: new Map([[70, 7]]), run: () => answer("") });
  assert.deepEqual(await createPanelService(fake.host).session({ program: "cursor", pid: 7 }), {
    error: "no running Cursor session under that process",
  });
});
