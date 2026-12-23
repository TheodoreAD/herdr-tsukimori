// The question a session ended its turn with: found in the end of the transcript, once for each turn.
import assert from "node:assert/strict";
import test from "node:test";
import { askedIn, closingOf, restingAgents } from "../../../config/herdr-app/mods/herdr-sessions/core/closing.js";
import { createClosings, LOOKS, SETTLE_MS, TAIL_LINES, TRIES } from "../../../config/herdr-app/mods/herdr-sessions/flows/closings.js";
import { createCommands } from "../../../config/herdr-app/mods/herdr-sessions/flows/commands.js";
import { HostError } from "../../../config/herdr-app/mods/herdr-sessions/shared/errors.js";
import { createFakeHost, sliceBytes } from "./support/fake-host.js";

const AT = Date.UTC(2026, 11, 23, 10);
const STAMP = new Date(AT).toISOString();

/** @param {unknown} record */
const line = (record) => JSON.stringify(record);
/** @param {string} text @param {Record<string, unknown>} [over] */
const reply = (text, over = {}) =>
  line({ type: "assistant", uuid: "u1", timestamp: STAMP, message: { stop_reason: "end_turn", content: [{ type: "text", text }] }, ...over });
/** @param {string} text */
const prompt = (text) => line({ type: "user", message: { content: text } });
const NOTES = [line({ type: "system", subtype: "turn_duration" }), line({ type: "last-prompt" }), line({ type: "session-owner" })];

for (const { name, text, title } of [
  { name: "a question at the end", text: "All done.\n\nShall I merge it?", title: "Shall I merge it?" },
  { name: "an offer", text: "Done. Want me to add a test too?", title: "Want me to add a test too?" },
  { name: "a question with a sentence after it", text: "Shall I merge it? If not, it stays open.", title: "Shall I merge it?" },
  { name: "a question before a list of choices", text: "Done.\n\nWhich port?\n\n- 80\n- 8080", title: "Which port?" },
  { name: "the last of several", text: "Merge it? And delete the branch?", title: "And delete the branch?" },
  { name: "a question in bold, with a link", text: "**Is [the plan](https://x.test/a?b=1) right?**", title: "Is the plan right?" },
  { name: "a question in quotes", text: 'The user asks: "is it done?"', title: '"is it done?"' },
]) {
  test(`${name} is found`, () => assert.equal(askedIn(text)?.title, title));
}

for (const { name, text } of [
  { name: "a question answered on the way", text: "Why did it fail? The port was taken.\n\nIt works now." },
  { name: "a question mark in code", text: "Run `git log --grep=what?` to see it." },
  { name: "a question mark in a block of code", text: "Try this:\n\n```\nready?\n```" },
  { name: "a question mark in a link", text: "See https://x.test/a?b=1 for more." },
  { name: "no question", text: "All done." },
  { name: "nothing", text: "" },
]) {
  test(`${name} asks nothing`, () => assert.equal(askedIn(text), null));
}

test("the whole closing is kept as one line, and what came before it is not", () => {
  assert.equal(askedIn("I did a lot.\n\nWhich **port**?\n\n1. 80\n2. `8080`")?.text, "Which port? 80 8080");
});

for (const { name, lines, expected } of [
  { name: "the last reply, whatever was noted after it", lines: [reply("Merge?"), ...NOTES], expected: "Merge?" },
  { name: "the reply before a command's output", lines: [reply("Merge?"), prompt("<command-name>/usage</command-name>")], expected: "Merge?" },
  {
    name: "the reply and not its thinking",
    lines: [reply("Merge?"), line({ type: "assistant", uuid: "u2", message: { stop_reason: "end_turn", content: [{ type: "thinking" }] } })],
    expected: "Merge?",
  },
  { name: "nothing once the person has written", lines: [reply("Merge?"), prompt("yes")], expected: undefined },
  { name: "nothing after an interruption", lines: [reply("Merge?"), line({ type: "user", message: { content: [{ type: "text", text: "[Request interrupted by user]" }] } })], expected: undefined },
  { name: "nothing while a tool runs", lines: [reply("Merge?", { message: { stop_reason: "tool_use", content: [{ type: "text", text: "Merge?" }] } })], expected: undefined },
  { name: "the session's reply, not a subagent's", lines: [reply("Merge?"), reply("Mine?", { isSidechain: true })], expected: "Merge?" },
  { name: "nothing in a cut line", lines: ['"type":"assistant"}'], expected: undefined },
]) {
  test(`the closing is ${name}`, () => assert.equal(closingOf(lines)?.text, expected));
}

test("an agent at rest is read, one that works or answers to another agent is not", () => {
  const agent = (/** @type {string} */ address, /** @type {string} */ status, /** @type {number | null} */ since = 5) => ({ address, status, since, seq: 9 });
  const agents = [agent("t1", "idle"), agent("t2", "done", null), agent("t3", "working"), agent("t4", "blocked"), agent("t5", "done")];
  const terminals = [{ address: "t5", parent: "t1" }, { address: "t1", parent: "gone" }, "damaged"];
  assert.deepEqual([...restingAgents(agents, terminals)], [["t1", 5], ["t2", 9]]);
});

/**
 * A machine with one transcript for each session.
 * @param {Record<string, string[]>} transcripts lines by session id
 * @param {{ big?: boolean }} [options] `big` is a file `hc` refuses
 */
function machine(transcripts, { big = false } = {}) {
  /** @type {string[]} */
  const read = [];
  const world = { now: AT + SETTLE_MS };
  const linesOf = (/** @type {string} */ path) => transcripts[path.split("/").at(-1)?.replace(".jsonl", "") ?? ""] ?? [];
  const { host } = createFakeHost({
    now: () => world.now,
    listDir: async () => ["site"],
    exists: async (path) => linesOf(path).length > 0,
    readLines: async (path, from) => {
      const lines = linesOf(path);
      if (big) return { kind: "too-big" };
      if (from > lines.length) return { kind: "past-end", total: lines.length };
      read.push(`${path.split("/").at(-1)} from ${from}`);
      return { kind: "lines", first: from, last: lines.length, total: lines.length, text: `${lines.slice(from - 1).join("\n")}\n` };
    },
    statFile: async (path) => ({ size: Buffer.byteLength(`${linesOf(path).join("\n")}\n`), mtimeMs: 0 }),
    readFrom: async (path, offset, count) => sliceBytes(`${linesOf(path).join("\n")}\n`, offset, count),
  });
  const sessions = new Map(Object.keys(transcripts).map((id) => [`t-${id}`, { pid: 1, sessionId: id }]));
  return { transcripts, read, world, sessions, closings: createClosings(host) };
}
/** @param {Map<string, unknown>} sessions @param {number} [at] */
const resting = (sessions, at = AT) => new Map([...sessions.keys()].map((address) => [address, at]));

test("the end of a transcript is read once for each turn that ends", async () => {
  const { transcripts, read, world, sessions, closings } = machine({ one: [...Array(500).fill(prompt("x")), reply("Merge?")] });
  assert.deepEqual((await closings.read(sessions, resting(sessions))).get("t-one"), {
    id: "reply-u1", title: "Merge?", text: "Merge?", choices: [], recommended: null, blocks: null, otherwise: null, from: null, file: null, at: AT, reply: true,
  });
  await closings.read(sessions, resting(sessions));
  assert.deepEqual(read, [`one.jsonl from ${501 - TAIL_LINES + 1}`]);
  assert.equal((await closings.read(sessions, new Map())).size, 0, "none while it works");
  transcripts.one = [reply("Done.")];
  world.now += 60_000;
  assert.equal((await closings.read(sessions, resting(sessions, AT + 1))).size, 0);
  assert.equal(read.length, 2);
});

test("a transcript that hc refuses is read by its last bytes", async () => {
  const { sessions, closings } = machine({ one: [prompt("x".repeat(500_000)), reply("Merge?")] }, { big: true });
  assert.equal((await closings.read(sessions, resting(sessions))).get("t-one")?.title, "Merge?");
});

test("a reply that is not written yet is waited for, a few times", async () => {
  const { transcripts, read, world, sessions, closings } = machine({ one: [prompt("go")] });
  world.now = AT + SETTLE_MS - 1;
  await closings.read(sessions, resting(sessions));
  assert.equal(read.length, 0, "not at once");
  world.now = AT + SETTLE_MS;
  await closings.read(sessions, resting(sessions));
  transcripts.one = [prompt("go"), reply("Merge?")];
  assert.equal((await closings.read(sessions, resting(sessions))).size, 1);
  const never = machine({ one: [prompt("go")] });
  for (let n = 0; n < TRIES + 2; n++) await never.closings.read(never.sessions, resting(never.sessions));
  assert.equal(never.read.length, TRIES);
});

test("after a start, a few are read at each look until all are", async () => {
  const ids = ["a", "b", "c", "d", "e"];
  const { sessions, closings } = machine(Object.fromEntries(ids.map((id) => [id, [reply("Merge?")]])));
  assert.equal((await closings.read(sessions, resting(sessions))).size, LOOKS);
  assert.equal((await closings.read(sessions, resting(sessions))).size, ids.length);
});

test("a transcript that cannot be read costs its question and nothing else", async () => {
  const { host } = createFakeHost({
    now: () => AT + SETTLE_MS,
    listDir: async () => ["site"],
    exists: async () => true,
    readLines: async () => {
      throw new HostError("hc: not found");
    },
  });
  const sessions = new Map([["t1", { pid: 1, sessionId: "one" }]]);
  assert.equal((await createClosings(host).read(sessions, resting(sessions))).size, 0);
});

test("what the other mods are told joins both kinds, without what was dismissed or asked twice", () => {
  const { host } = createFakeHost();
  const { joinQuestions } = createCommands(host, /** @type {never} */ ({}));
  const listed = /** @type {never} */ ([{ id: "a", blocks: null, at: 3, address: "t1" }, { id: "b", blocks: null, at: 1, address: null }]);
  const replies = /** @type {never} */ (new Map([["t1", { id: "reply-1", blocks: null, at: 2 }], ["t2", { id: "reply-2", blocks: null, at: 2 }], ["t3", { id: "reply-3", blocks: null, at: 2 }]]));
  assert.deepEqual(joinQuestions(listed, replies, ["reply-3"]).map(({ id, address }) => [id, address]), [["b", null], ["reply-2", "t2"], ["a", "t1"]]);
});
