// Whose a session is to close, out of the records of the parallel-agents-taudelta skill.
import assert from "node:assert/strict";
import test from "node:test";
import { whoseIs } from "../../../config/herdr-app/mods/herdr-sessions/core/drivers.js";
import { readDrivers, RECORDS_FOLDER } from "../../../config/herdr-app/mods/herdr-sessions/flows/drivers.js";
import { createFakeHost, createMemoryFiles } from "./support/fake-host.js";

/** What `sessions.py start` writes, as far as it is read. @param {Record<string, unknown>} [over] */
const record = (over = {}) => JSON.stringify({ session: "job", state: "open", driver: "main", driver_name: "Main", ...over });

for (const [what, text, whose] of /** @type {const} */ ([
  ["no record", null, { kind: "own" }],
  ["one that was started", record(), { kind: "driven", driver: "main", name: "Main" }],
  ["one that was handed its job", record({ driver: null, handed_by: "Main" }), { kind: "own" }],
  ["one whose driver is not known", record({ driver: null, driver_name: null }), { kind: "driven", driver: null, name: null }],
  ["a record half written", '{ "session": "jo', { kind: "driven", driver: null, name: null }],
  ["a record of another form", "[]", { kind: "driven", driver: null, name: null }],
]))
  test(`whose a session is: ${what}`, () => assert.deepEqual(whoseIs(text), whose));

test("every session is told of, only its own record is read, and a driver that is gone is said", async () => {
  const folder = `/home/test/${RECORDS_FOLDER}`;
  const fs = createMemoryFiles({ [`${folder}/job.json`]: record(), [`${folder}/lost.json`]: record({ driver: "gone" }) });
  /** @type {string[]} */
  const read = [];
  const { host } = createFakeHost({
    readText: async (path) => {
      read.push(path.slice(folder.length + 1));
      return fs.readText(path);
    },
  });
  const ids = { t1: "main", t2: "job", t3: "lost", t4: "../questions/x" };
  const sessions = new Map(Object.entries(ids).map(([address, sessionId]) => [address, { pid: 1, sessionId }]));
  assert.deepEqual(await readDrivers(host, sessions), {
    t1: { own: true },
    t2: { own: false, name: "Main", here: true },
    t3: { own: false, name: "Main", here: false },
  });
  assert.deepEqual(read, ["main.json", "job.json", "lost.json"]);
});
