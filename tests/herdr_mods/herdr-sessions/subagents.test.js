// Which subagents run in a session: those without an end that began after the session's process did.
import assert from "node:assert/strict";
import test from "node:test";
import { beganAt, subagentOf } from "../../../config/herdr-app/mods/herdr-sessions/core/subagents.js";
import { createSubagents, END_MS, STOPPED_MS, TRIES } from "../../../config/herdr-app/mods/herdr-sessions/flows/subagents.js";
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
  const world = { now: STARTED };
  let ending = "";
  const { host } = createFakeHost({
    now: () => world.now,
    readText: fs.readText,
    listDir: fs.listDir,
    exists: fs.exists,
    readLines: async (path, from) => {
      const text = fs.files.get(path);
      if (text === undefined) {
        launched.push(path.slice(FOLDER.length + 1));
        return { kind: "missing" };
      }
      const lines = text.split("\n").slice(0, -1);
      if (from > lines.length) {
        ending = path; // the length was asked for, so what is read next is its end
        return { kind: "past-end", total: lines.length };
      }
      if (from === 1 && ending !== path) launched.push(path.slice(FOLDER.length + 1));
      ending = "";
      return { kind: "lines", first: from, last: lines.length, total: lines.length, text: `${lines.slice(from - 1).join("\n")}\n` };
    },
  });
  return { fs, launched, world, subagents: createSubagents(host) };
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

test("one that was stopped leaves the list, though nothing marks its end, and comes back when it is sent on", async () => {
  const { fs, world, subagents } = machine();
  const shown = async () => (await subagents.read(SESSIONS)).t1?.map((one) => one.id);
  const stopped = `${JSON.stringify({ type: "user", message: { content: [{ type: "text", text: "[Request interrupted by user for tool use]" }] } })}\n`;
  const note = `${JSON.stringify({ type: "api-request" })}\n`;
  assert.deepEqual(await shown(), ["b", "a"]);
  fs.files.set(`${FOLDER}/a.jsonl`, began("12") + stopped + note);
  assert.deepEqual(await shown(), ["b", "a"], "not looked at again at once: a look is two programs");
  world.now += END_MS;
  assert.deepEqual(await shown(), ["b"]);
  fs.files.set(`${FOLDER}/a.jsonl`, began("12") + stopped + began("13"));
  world.now += STOPPED_MS;
  assert.deepEqual(await shown(), ["b", "a"]);
});

test("one that was stopped before the mod was loaded is never shown", async () => {
  const { fs, subagents } = machine();
  fs.files.set(`${FOLDER}/a.jsonl`, `${began("12")}${JSON.stringify({ type: "user", message: { content: "[Request interrupted by user]" } })}\n`);
  assert.deepEqual((await subagents.read(SESSIONS)).t1?.map((one) => one.id), ["b"]);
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
