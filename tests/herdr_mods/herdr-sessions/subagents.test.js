// Which subagents run in a session: those without an end that began after the session's process did.
import assert from "node:assert/strict";
import test from "node:test";
import { beganAt, subagentOf } from "../../../config/herdr-app/mods/herdr-sessions/core/subagents.js";
import { createSubagents, TRIES } from "../../../config/herdr-app/mods/herdr-sessions/flows/subagents.js";
import { createFakeHost, createMemoryFiles } from "./support/fake-host.js";

const FOLDER = "/home/test/.claude/projects/site/one/subagents";
const STARTED = Date.UTC(2026, 11, 22, 10);
const SESSIONS = new Map([["t1", { pid: 1, sessionId: "one", startedAt: STARTED }]]);

/** @param {string} name @param {Record<string, unknown>} [over] */
const meta = (name, over = {}) => JSON.stringify({ agentType: "general-purpose", description: name, model: "sonnet", ...over });
/** @param {string} hour */
const began = (hour) => `${JSON.stringify({ type: "user", timestamp: `2026-12-22T${hour}:00:00.000Z` })}\n`;
/** @param {string} hour a message queued in the session, which is copied in before the subagent's first prompt */
const queued = (hour) => `${JSON.stringify({ type: "attachment", attachment: { type: "queued_command" }, timestamp: `2026-12-22T${hour}:00:00.000Z` })}\n`;

function machine() {
  const fs = createMemoryFiles({
    "/home/test/.claude/projects/site/one.jsonl": "",
    [`${FOLDER}/a.meta.json`]: meta("Later one"),
    [`${FOLDER}/a.jsonl`]: began("12"),
    [`${FOLDER}/b.meta.json`]: meta("Earlier one", { effort: "high", toolUseId: "toolu_b" }),
    [`${FOLDER}/b.jsonl`]: began("11"),
    [`${FOLDER}/c.meta.json`]: meta("Ended", { finished: true }),
    [`${FOLDER}/c.jsonl`]: began("11"),
    [`${FOLDER}/d.meta.json`]: meta("Went down with an earlier process"),
    [`${FOLDER}/d.jsonl`]: began("09"),
  });
  /** @type {string[]} */
  const launched = [];
  const { host } = createFakeHost({
    readText: fs.readText,
    listDir: fs.listDir,
    exists: fs.exists,
    readLines: async (path) => {
      launched.push(path.slice(FOLDER.length + 1));
      const text = fs.files.get(path);
      return text === undefined ? { kind: "missing" } : { kind: "lines", first: 1, last: 1, total: 1, text };
    },
  });
  return { fs, launched, subagents: createSubagents(host) };
}

test("the running ones are listed by when they began, without the ended and the left over", async () => {
  const { subagents } = machine();
  assert.deepEqual(await subagents.read(SESSIONS), {
    t1: [
      { id: "b", name: "Earlier one", model: "sonnet", effort: "high", call: "toolu_b", at: Date.UTC(2026, 11, 22, 11) },
      { id: "a", name: "Later one", model: "sonnet", effort: null, call: null, at: Date.UTC(2026, 11, 22, 12) },
    ],
  });
});

test("one began with its first prompt, not with the older messages copied in before it", async () => {
  const { fs, subagents } = machine();
  fs.files.set(`${FOLDER}/a.jsonl`, queued("08") + queued("11") + began("12"));
  assert.deepEqual((await subagents.read(SESSIONS)).t1?.map(({ id, at }) => [id, at]), [
    ["b", Date.UTC(2026, 11, 22, 11)],
    ["a", Date.UTC(2026, 11, 22, 12)],
  ]);
});

test("one that ends leaves the list, and each transcript is asked for its beginning once", async () => {
  const { fs, launched, subagents } = machine();
  await subagents.read(SESSIONS);
  fs.files.set(`${FOLDER}/b.meta.json`, meta("Earlier one", { finished: true }));
  assert.deepEqual((await subagents.read(SESSIONS)).t1?.map((one) => one.id), ["a"]);
  fs.files.set(`${FOLDER}/a.meta.json`, meta("Later one", { finished: true }));
  assert.deepEqual(await subagents.read(SESSIONS), {});
  assert.deepEqual(launched.sort(), ["a.jsonl", "b.jsonl", "d.jsonl"]);
});

test("one that ended and was sent on is listed again, also when it began before the session's process", async () => {
  const { fs, launched, subagents } = machine();
  fs.files.set(`${FOLDER}/d.meta.json`, meta("Earlier process", { finished: true }));
  assert.deepEqual((await subagents.read(SESSIONS)).t1?.map((one) => one.id), ["b", "a"]);
  fs.files.set(`${FOLDER}/c.meta.json`, meta("Ended")); // Claude Code takes the mark out when it is resumed
  fs.files.set(`${FOLDER}/d.meta.json`, meta("Earlier process"));
  assert.deepEqual((await subagents.read(SESSIONS)).t1?.map((one) => one.id), ["d", "b", "c", "a"]);
  fs.files.set(`${FOLDER}/c.meta.json`, meta("Ended", { finished: true }));
  assert.deepEqual((await subagents.read(SESSIONS)).t1?.map((one) => one.id), ["d", "b", "a"]);
  assert.deepEqual(launched.sort(), ["a.jsonl", "b.jsonl", "c.jsonl", "d.jsonl"]);
});

test("one whose transcript never begins is asked for a few times, not for ever", async () => {
  const { fs, launched, subagents } = machine();
  fs.files.delete(`${FOLDER}/a.jsonl`);
  for (let n = 0; n < TRIES + 3; n += 1) await subagents.read(SESSIONS);
  assert.equal(launched.filter((path) => path === "a.jsonl").length, TRIES);
});

test("a session without a transcript runs none", async () => {
  const { subagents } = machine();
  assert.deepEqual(await subagents.read(new Map([["t2", { pid: 2, sessionId: "new" }]])), {});
});

test("what is missing or damaged in the records", () => {
  assert.deepEqual(subagentOf("a", '{"agentType": "Explore", "model": "inherit"}').subagent, { id: "a", name: "Explore", model: null, effort: null, call: null });
  assert.deepEqual(subagentOf("a", '{"agent').subagent, { id: "a", name: "subagent", model: null, effort: null, call: null });
  assert.equal(beganAt('{"timestamp": "yesterday"}\n'), undefined);
  assert.equal(beganAt(""), undefined);
  assert.equal(beganAt(`${queued("08")}${queued("09")}{"type":"us`), Date.UTC(2026, 11, 22, 9), "no prompt in what was read: the last time in it");
});
