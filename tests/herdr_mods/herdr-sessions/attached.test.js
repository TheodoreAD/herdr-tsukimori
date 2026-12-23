// A tab that shows a background session (`claude attach <id>`), saved and brought back.
import assert from "node:assert/strict";
import test from "node:test";
import { paneLaunch, resumeArgv, resumesInPlace } from "../../../config/herdr-app/mods/herdr-sessions/core/resume.js";
import { buildSnapshot, savedSessionIds } from "../../../config/herdr-app/mods/herdr-sessions/core/snapshot.js";
import { LAST_RESTORE, noteRestore } from "../../../config/herdr-app/mods/herdr-sessions/flows/restore.js";
import { createFakeHost, createMemoryFiles } from "./support/fake-host.js";

/** @import { SavedPane } from "../../../config/herdr-app/mods/herdr-sessions/core/resume.js" */

const ENV = { platform: "linux", shell: "/bin/zsh" };
const JOB = "3b930860";
const RUNNING = { pid: 90, sessionId: "s-1", cwd: "/work", name: "job", jobId: JOB };
const PARENTS = new Map([[10, 1], [11, 10], [90, 1]]);
const ATTACHED = new Map([[11, JOB]]);
const ALWAYS = () => true;

const LAYOUT = {
  value: { spaces: [{ id: "sp", tabs: [{ id: "tb", root: { type: "block", id: "p", content: { terminal: "t1" } } }] }] },
};
const TERMINAL = { address: "t1", state: "live", pid: 10, argv: ["zsh"], cwd: "/work" };

const saved = () => buildSnapshot(LAYOUT, [TERMINAL], [RUNNING], PARENTS, "", new Map(), ATTACHED);
/** @returns {SavedPane} */
const savedPane = () => /** @type {SavedPane} */ (saved().spaces[0]?.tabs[0]?.panes[0]);
const space = () => ({ tabs: [{ panes: [savedPane()] }] });

test("the session an attached pane shows is saved with it, and with its job", () => {
  assert.deepEqual(savedPane().claude, { session: "s-1", cwd: "/work", name: "job", job: JOB });
  assert.deepEqual(savedSessionIds(saved()), ["s-1"]);
});

test("a background session that no pane is attached to by its job is saved without one", () => {
  const own = buildSnapshot(LAYOUT, [TERMINAL], [{ ...RUNNING, pid: 11 }], PARENTS, "");
  assert.deepEqual(own.spaces[0]?.tabs[0]?.panes[0]?.claude, { session: "s-1", cwd: "/work", name: "job" });
});

test("a pane is attached again while its session runs in the background, and goes on with it when it does not", () => {
  const shell = [TERMINAL];
  const alive = new Map([[10, 1], [90, 1]]);
  assert.deepEqual(resumesInPlace(space(), shell, [RUNNING], alive, ALWAYS, ENV), [["t1", `cd '/work' && claude attach ${JOB}`, `claude attach ${JOB}`]]);
  assert.deepEqual(resumesInPlace(space(), shell, [], alive, ALWAYS, ENV), [["t1", "cd '/work' && claude --resume s-1", "claude --resume s-1"]]);
  assert.deepEqual(paneLaunch(savedPane(), new Set(["s-1"]), ALWAYS, ENV, new Set([JOB]))[2], `claude attach ${JOB}`);
});

test("a session that runs on in a terminal of its own is not attached to and not started again", () => {
  const { jobId: _jobId, ...elsewhere } = RUNNING;
  assert.deepEqual(resumesInPlace(space(), [TERMINAL], [elsewhere], new Map([[10, 1], [90, 1]]), ALWAYS, ENV), []);
});

test("two panes that showed one session do not both start it", () => {
  const two = { tabs: [{ panes: [savedPane(), { ...savedPane(), terminal: "t2" }] }] };
  const shells = [TERMINAL, { ...TERMINAL, address: "t2", pid: 20 }];
  assert.deepEqual(resumesInPlace(two, shells, [], new Map(), ALWAYS, ENV).map(([address]) => address), ["t1"]);
  /** @type {Set<string>} */
  const running = new Set();
  assert.equal(paneLaunch(savedPane(), running, ALWAYS, ENV)[2], "claude --resume s-1");
  assert.equal(paneLaunch(savedPane(), running, ALWAYS, ENV)[2], "shell (Claude session s-1 still running)");
});

test("a pane that was the agent itself comes back as a shell with the agent in it", () => {
  assert.deepEqual(resumeArgv(["/usr/bin/claude", "attach", JOB], "s-1", ENV), ["/bin/zsh", "-c", 'claude --resume s-1; exec "/bin/zsh"']);
});

test("what a restore did is written down, in place of the one before", async () => {
  const fs = createMemoryFiles({ [`/state/${LAST_RESTORE}`]: "old" });
  const { host } = createFakeHost({ ...fs, makeDir: async () => {} });

  await noteRestore(host, { stateDir: "/state" }, ["restoring x", "- site"]);

  assert.equal(fs.files.get(`/state/${LAST_RESTORE}`), "1970-01-01T00:00:00+00:00\nrestoring x\n- site\n");
});
