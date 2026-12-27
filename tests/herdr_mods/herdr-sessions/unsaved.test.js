// Whether a session's work is saved. "Not known" must never read as "nothing to lose".
import assert from "node:assert/strict";
import test from "node:test";
import { countIn, unsavedIn } from "../../../config/herdr-app/mods/herdr-sessions/core/unsaved.js";
import { createUnsaved, FRESH_MS } from "../../../config/herdr-app/mods/herdr-sessions/flows/unsaved.js";
import { HostError } from "../../../config/herdr-app/mods/herdr-sessions/shared/errors.js";

const HEAD = "# branch.oid 1234\n# branch.head main\n";
const CLEAN = `${HEAD}# branch.upstream origin/main\n# branch.ab +0 -3\n`;

for (const [what, text, expected] of /** @type {const} */ ([
  ["clean and pushed, though behind", CLEAN, { files: 0, commits: 0 }],
  ["two commits ahead", `${HEAD}# branch.upstream origin/main\n# branch.ab +2 -0\n`, { files: 0, commits: 2 }],
  ["changed, renamed, unmerged and new files", `${CLEAN}1 .M N... a\n2 R. N... b\nu UU N... c\n? d\n`, { files: 4, commits: 0 }],
  ["no upstream", HEAD, { files: 0, commits: null }],
  ["an upstream that is gone", `${HEAD}# branch.upstream origin/old\n`, { files: 0, commits: null }],
]))
  test(`git status: ${what}`, () => assert.deepEqual(unsavedIn(text), expected));

test("a count is a number and nothing else", () => {
  assert.equal(countIn("12\n"), 12);
  assert.equal(countIn(""), null);
  assert.equal(countIn("fatal: bad revision"), null);
});

/** @param {(args: string[]) => string | null} answer what git prints, null for a failure */
function world(answer) {
  const state = { now: 1_000_000, ran: /** @type {string[][]} */ ([]), answer };
  const host = {
    now: () => state.now,
    run: async (/** @type {string} */ command, /** @type {string[]} */ args) => {
      state.ran.push([command, ...args]);
      const said = state.answer(args);
      return { code: said === null ? 128 : 0, stdout: said ?? "", stderr: "" };
    },
  };
  const unsaved = createUnsaved(host);
  const sessions = new Map(["t1", "t2"].map((address) => [address, { pid: 1, sessionId: address, cwd: `/work/${address}` }]));
  /** Looks, lets git answer, and looks again. @param {[string, number][]} resting */
  const look = async (resting) => {
    unsaved.read(sessions, new Map(resting));
    await new Promise((resolve) => setImmediate(resolve));
    return unsaved.read(sessions, new Map(resting));
  };
  return { state, unsaved, sessions, look };
}

test("a clean folder is known with the next look, and git takes no lock", async () => {
  const { state, look } = world(() => CLEAN);
  assert.deepEqual(await look([["t1", 5]]), { t1: { files: 0, commits: 0 } });
  assert.deepEqual(state.ran, [["git", "--no-optional-locks", "-C", "/work/t1", "status", "--porcelain=v2", "--branch"]]);
});

test("without an upstream it counts the commits that no remote has", async () => {
  const { look } = world((args) => (args.includes("rev-list") ? "3\n" : HEAD));
  assert.deepEqual(await look([["t1", 5]]), { t1: { files: 0, commits: 3 } });
});

test("where git fails, for the status or for the count, nothing is said", async () => {
  assert.deepEqual(await world(() => null).look([["t1", 5]]), {});
  assert.deepEqual(await world((args) => (args.includes("rev-list") ? null : HEAD)).look([["t1", 5]]), {});
});

test("where git is missing or too slow, nothing is said", async () => {
  const { look } = world(() => {
    throw new HostError("git: timed out");
  });
  assert.deepEqual(await look([["t1", 5]]), {});
});

test("an answer that was good is forgotten when git fails a minute later", async () => {
  const { state, look } = world(() => CLEAN);
  await look([["t1", 5]]);
  state.answer = () => null;
  state.now += FRESH_MS;
  assert.deepEqual(await look([["t1", 5]]), {});
});

test("a session that works again, or has ended another turn, is not known until git is asked anew", async () => {
  const { state, unsaved, sessions, look } = world(() => CLEAN);
  await look([["t1", 5]]);
  assert.deepEqual(unsaved.read(sessions, new Map()), {});
  await look([["t1", 5]]);
  state.answer = () => `${CLEAN}? new\n`;
  assert.deepEqual(unsaved.read(sessions, new Map([["t1", 6]])), {});
});

test("one folder is asked about at a time, each within a minute once", async () => {
  const { state, look } = world(() => CLEAN);
  assert.deepEqual(Object.keys(await look([["t1", 5], ["t2", 5]])), ["t1"]);
  assert.deepEqual(Object.keys(await look([["t1", 5], ["t2", 5]])), ["t1", "t2"]);
  await look([["t1", 5], ["t2", 5]]);
  assert.equal(state.ran.length, 2);
});

test("a session whose folder is not known is not asked about", async () => {
  const { state, unsaved } = world(() => CLEAN);
  assert.deepEqual(unsaved.read(new Map([["t1", { pid: 1, sessionId: "s", cwd: null }]]), new Map([["t1", 5]])), {});
  assert.deepEqual(state.ran, []);
});
