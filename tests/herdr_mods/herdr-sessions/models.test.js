// Which model and effort each terminal's session runs on: matched through the process table now and then,
// read from the status line's file each time.
import assert from "node:assert/strict";
import test from "node:test";
import { modelOf, withOthers } from "../../../config/herdr-app/mods/herdr-sessions/core/models.js";
import { createAgentSessions, MATCH_MS, TRIES } from "../../../config/herdr-app/mods/herdr-sessions/flows/agent-sessions.js";
import { createModels } from "../../../config/herdr-app/mods/herdr-sessions/flows/models.js";
import { createFakeHost, createMemoryFiles } from "./support/fake-host.js";

const STATUS = "/home/test/.cache/claude-status";
const RECORDS = "/home/test/.claude/sessions";

/** @param {string} id @param {string} level */
const status = (id, level) => JSON.stringify({ model: { id }, effort: { level } });

/** Two terminals: t1 runs a session under its shell, t2 shows a background one with `claude attach`. */
function machine() {
  const fs = createMemoryFiles({
    [`${RECORDS}/11.json`]: JSON.stringify({ pid: 11, sessionId: "one", updatedAt: 5 }),
    [`${RECORDS}/30.json`]: JSON.stringify({ pid: 30, sessionId: "two", jobId: "job2", updatedAt: 5 }),
    [`${STATUS}/one.json`]: status("claude-opus-5-6", "high"),
    [`${STATUS}/two.json`]: status("claude-haiku-5-5", "medium"),
  });
  const world = { now: 0, tables: 0 };
  const { host } = createFakeHost({
    now: () => world.now,
    readText: fs.readText,
    listDir: fs.listDir,
    hcCall: async () => [
      { terminals: [{ address: "t1", state: "live", pid: 10 }, { address: "t2", state: "live", pid: 20 }, { address: "t3", state: "live", pid: 40 }] },
    ],
    processTable: async () => {
      world.tables += 1;
      return { parents: new Map([[10, 1], [11, 10], [20, 1], [21, 20], [30, 1], [40, 1]]), attached: new Map([[21, "job2"]]), bootMs: 0 };
    },
  });
  const sessions = createAgentSessions(host);
  const models = createModels(host);
  return { fs, world, models: { read: async (/** @type {string[]} */ agents) => models.read(await sessions.read(agents)) } };
}

test("a session under the shell and one shown by claude attach are both found, a plain shell is left out", async () => {
  const { models } = machine();
  assert.deepEqual(await models.read(["t1", "t2"]), {
    t1: { model: "claude-opus-5-6", effort: "high" },
    t2: { model: "claude-haiku-5-5", effort: "medium" },
  });
});

test("a changed effort is read without another process table, until the match is old", async () => {
  const { fs, world, models } = machine();
  await models.read(["t1", "t2"]);
  fs.files.set(`${STATUS}/one.json`, status("claude-opus-5-6", "xhigh"));
  world.now = MATCH_MS - 1;
  assert.equal((await models.read(["t1", "t2"])).t1?.effort, "xhigh");
  assert.equal(world.tables, 1);
  world.now = MATCH_MS;
  await models.read(["t1", "t2"]);
  assert.equal(world.tables, 2);
});

test("an agent that is not Claude Code is looked for a few times, not for ever", async () => {
  const { world, models } = machine();
  for (let n = 0; n < TRIES + 3; n += 1) await models.read(["t1", "t3"]);
  assert.equal(world.tables, TRIES);
});

test("a file read half written keeps the last answer", async () => {
  const { fs, models } = machine();
  await models.read(["t1"]);
  fs.files.set(`${STATUS}/one.json`, '{"model": {"id": "cl');
  assert.deepEqual((await models.read(["t1"])).t1, { model: "claude-opus-5-6", effort: "high" });
});

test("a status line input without a model or an effort", () => {
  assert.equal(modelOf('{"effort": {"level": "high"}}'), undefined);
  assert.equal(modelOf("[]"), undefined);
  assert.deepEqual(modelOf('\ufeff{"model": {"id": "claude-haiku-5-5"}}'), { model: "claude-haiku-5-5", effort: null });
});

test("the other programs' models are added for the agents there are, and Claude Code's own word goes first", () => {
  const mine = { t1: { model: "claude-opus-5-6", effort: "high" } };
  const luna = { model: "gpt-6-luna", effort: "medium", step: "small" };
  assert.deepEqual(withOthers(mine, { t1: luna, t2: luna, gone: luna }, ["t1", "t2", "t3"]), { ...mine, t2: luna });
  assert.deepEqual(withOthers(mine, null, ["t1"]), mine);
});
