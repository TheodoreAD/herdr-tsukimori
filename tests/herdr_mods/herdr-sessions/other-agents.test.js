// Codex, Copilot and Antigravity across a reboot: which session each terminal has when the layout is saved, and what
// brings it back. Their files are written by hand after the real ones, with invented ids.
import assert from "node:assert/strict";
import test from "node:test";
import { resumeArgv } from "../../../config/herdr-app/mods/herdr-sessions/core/resume.js";
import { pendingRestore } from "../../../config/herdr-app/mods/herdr-sessions/flows/pending.js";
import { restoreSessions } from "../../../config/herdr-app/mods/herdr-sessions/flows/restore.js";
import { saveSnapshot } from "../../../config/herdr-app/mods/herdr-sessions/flows/save.js";
import { memoryFileAccess } from "../support/memory-files.js";
import { createFakeHost, createMemoryFiles } from "./support/fake-host.js";

/** @import { OtherSession } from "../../../config/herdr-app/mods/herdr-sessions/core/other-programs.js" */
/** @import { Terminal } from "../../../config/herdr-app/mods/herdr-sessions/core/snapshot.js" */

const NOW = Date.UTC(2026, 11, 23, 12);
const HOUR = 3_600_000;
const HOME = "/home/test";
const SETTINGS = { stateDir: "/state" };
const WINDOWS = { platform: "win32", shell: null };

/** @param {number} at @param {string} tail a Codex thread's id, which starts with the time it began */
const thread = (at, tail) => {
  const hex = at.toString(16).padStart(12, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8)}-7000-8000-${tail.padStart(12, "0")}`;
};
const OLDER = thread(NOW - 3 * HOUR, "1");
const NEWER = thread(NOW - 2 * HOUR, "2");
const COPILOT = "11111111-2222-3333-4444-555555555555";
const ANTIGRAVITY = "22222222-3333-4444-5555-666666666666";
const LOG = `${HOME}/.gemini/antigravity-cli/log/cli-20261223_090000.log`;

/** @param {string} id @param {string} [cwd] @returns {Record<string, string>} */
const codexThread = (id, cwd = "/work") => ({
  [`${HOME}/.codex/sessions/2026/12/23/rollout-2026-12-23T09-00-00-${id}.jsonl`]: `${JSON.stringify({ type: "session_meta", payload: { id, cwd, source: "cli" } })}\n`,
});
const FILES = {
  ...codexThread(OLDER),
  ...codexThread(NEWER),
  [`${HOME}/.copilot/session-state/${COPILOT}/events.jsonl`]: "{}\n",
  [`${HOME}/.copilot/session-state/${COPILOT}/inuse.20.lock`]: "20",
  [`${HOME}/.copilot/session-state/${COPILOT}/workspace.yaml`]: "cwd: /pilot\nupdated_at: 2026-12-23T11:00:00.000Z\n",
  [LOG]: `x] Starting language server process with pid 30\nx] Created conversation ${ANTIGRAVITY} (backend)\n`,
  [`${HOME}/.gemini/antigravity-cli/history.jsonl`]: `${JSON.stringify({ workspace: "/gravity", conversationId: ANTIGRAVITY })}\n`,
  [`${HOME}/.gemini/antigravity-cli/brain/${ANTIGRAVITY}/.system_generated/logs/transcript_full.jsonl`]: "{}\n",
};

/** @param {string} address @param {number} pid @param {string | null} app @param {Partial<Terminal>} [more] @returns {Terminal} */
const terminal = (address, pid, app, more = {}) => ({
  address,
  state: "live",
  pid,
  argv: ["pwsh", "-NoExit", "-Command", "hook"],
  cwd: "/work",
  title: "work",
  created_ms: NOW - 5 * HOUR,
  status: app === null ? null : { app, state: "idle" },
  ...more,
});
const ALL = [terminal("t1", 1, "codex"), terminal("t2", 2, "copilot"), terminal("t3", 3, "antigravity")];

/**
 * A machine whose layout is one space with a tab for each terminal.
 * @param {Terminal[]} terminals
 * @param {{ files?: Record<string, string>, spaces?: boolean, bootMs?: number, now?: number }} [options]
 */
function machine(terminals, { files = FILES, spaces = true, bootMs = NOW - 10 * HOUR, now = NOW } = {}) {
  const fs = createMemoryFiles(files);
  /** @type {string[][]} */
  const sent = [];
  /** @type {{ command: string, params: Record<string, unknown> }[]} */
  const did = [];
  const tabs = terminals.map(({ address }) => ({
    id: `tb-${address}`,
    name: address,
    root: { type: "block", id: `p-${address}`, content: { terminal: address } },
  }));
  const layout = { version: 1, value: { spaces: spaces ? [{ id: "sp1", name: "site", folder: "/work", tabs }] : [] } };
  const { host } = createFakeHost({
    ...memoryFileAccess(fs.files),
    platform: "win32",
    now: () => now,
    readText: fs.readText,
    writeText: fs.writeText,
    listDir: fs.listDir,
    exists: fs.exists,
    removeFiles: fs.removeFiles,
    makeDir: async () => {},
    processTable: async () => ({ parents: new Map([[1, 0], [2, 0], [3, 0], [20, 2], [30, 3]]), attached: new Map(), bootMs }),
    hcCall: async (requests) => requests.map(({ method }) => (method === "doc.get" ? layout : { terminals })),
    hcSend: async (address, text) => void sent.push([address, text]),
    appDo: async (command, params) => {
      did.push({ command, params });
      return { space: "sp2", terminal: `new${did.length}` };
    },
  });
  return { host, files: fs.files, sent, did };
}

/** @param {ReturnType<typeof machine>} made */
async function savedAgents(made) {
  const { message } = await saveSnapshot(made.host, SETTINGS);
  const path = [...made.files.keys()].filter((one) => one.startsWith("/state/snapshots/")).at(-1) ?? "";
  /** @type {{ spaces: { tabs: { panes: { terminal: string, agent?: OtherSession }[] }[] }[] }} */
  const snap = JSON.parse(made.files.get(path) ?? "null");
  const panes = snap.spaces.flatMap((space) => space.tabs.flatMap((tab) => tab.panes));
  return { message, agents: Object.fromEntries(panes.map((pane) => [pane.terminal, pane.agent])) };
}

/** After a reboot: the files the first machine left, terminals that are shells again, and a later boot.
 * @param {ReturnType<typeof machine>} before @param {Terminal[]} terminals @param {boolean} [spaces] */
const rebooted = (before, terminals, spaces = true) =>
  machine(terminals, { files: Object.fromEntries(before.files), spaces, bootMs: NOW + HOUR, now: NOW + 2 * HOUR });
const SHELLS = ALL.map((one) => ({ ...one, status: null }));

test("each program's session is saved with its pane, with the folder it works in", async () => {
  const { agents, message } = await savedAgents(machine(ALL));

  assert.deepEqual(agents, {
    t1: { program: "codex", session: NEWER, cwd: "/work" },
    t2: { program: "copilot", session: COPILOT, cwd: "/pilot" },
    t3: { program: "antigravity", session: ANTIGRAVITY, cwd: "/gravity" },
  });
  assert.match(message, /1 spaces, 3 tabs, 0 Claude sessions, 1 Codex, 1 Copilot, 1 Antigravity$/u);
});

test("after a reboot each surviving shell is told to go on with the session it had", async () => {
  const before = machine(ALL);
  await saveSnapshot(before.host, SETTINGS);
  const after = rebooted(before, SHELLS);

  assert.equal(await pendingRestore(after.host, SETTINGS, { once: true }), 3);
  await restoreSessions(after.host, SETTINGS, { dryRun: false });

  assert.deepEqual(after.sent, [
    ["t1", `Set-Location -LiteralPath '/work'; codex resume ${NEWER}`],
    ["t2", `Set-Location -LiteralPath '/pilot'; copilot --resume=${COPILOT}`],
    ["t3", `Set-Location -LiteralPath '/gravity'; agy --conversation ${ANTIGRAVITY}`],
  ]);
});

test("a space that is gone is made again with each program in it", async () => {
  const before = machine(ALL);
  await saveSnapshot(before.host, SETTINGS);
  const after = rebooted(before, [], false);

  await restoreSessions(after.host, SETTINGS, { dryRun: false });

  assert.deepEqual(
    after.did.map(({ command, params }) => [command, params.folder, /** @type {string[]} */ (params.argv).at(-1)]),
    [
      ["space.new", "/work", `hook; codex resume ${NEWER}`],
      ["tab.new", "/pilot", `hook; copilot --resume=${COPILOT}`],
      ["tab.new", "/gravity", `hook; agy --conversation ${ANTIGRAVITY}`],
    ],
  );
});

test("nothing is typed into a terminal that has an agent in it, or that Herdr brings back itself", async () => {
  const before = machine(ALL);
  await saveSnapshot(before.host, SETTINGS);
  const [codex, copilot, antigravity] = SHELLS;
  assert.ok(codex && copilot && antigravity);
  const after = rebooted(before, [
    { ...codex, status: { app: "codex", state: "idle" } },
    { ...copilot, foreground: { argv: ["pwsh", "-Command", "hook; & 'herdr-core.exe' __resume 'x.json'"] } },
    antigravity,
  ]);

  await restoreSessions(after.host, SETTINGS, { dryRun: false });

  assert.deepEqual(after.sent.map(([address]) => address), ["t3"]);
});

test("a session whose file is gone is not gone on with", async () => {
  const before = machine(ALL);
  await saveSnapshot(before.host, SETTINGS);
  for (const path of [...before.files.keys()]) if (path.includes(COPILOT) || path.includes(NEWER)) before.files.delete(path);
  const after = rebooted(before, SHELLS);

  await restoreSessions(after.host, SETTINGS, { dryRun: false });

  assert.deepEqual(after.sent.map(([address]) => address), ["t3"]);
});

test("two Codex terminals in one folder have two sessions, and the newer terminal none from before it", async () => {
  const two = await savedAgents(machine([terminal("t1", 1, "codex"), terminal("t2", 2, "codex")]));
  assert.deepEqual([two.agents.t1?.session, two.agents.t2?.session].sort(), [OLDER, NEWER].sort());

  const late = await savedAgents(machine([terminal("t1", 1, "codex"), terminal("t2", 2, "codex", { created_ms: NOW - HOUR })]));
  assert.deepEqual([late.agents.t1?.session, late.agents.t2], [NEWER, undefined]);
});

test("a Codex terminal that a restore made keeps its session until the next one, though nobody typed in it", async () => {
  const made = terminal("t9", 1, "codex", { created_ms: NOW - 1000, argv: ["pwsh", "-Command", `hook; codex resume ${OLDER}`] });

  const { agents } = await savedAgents(machine([made, terminal("t1", 2, "codex")]));

  assert.deepEqual([agents.t9?.session, agents.t1?.session], [OLDER, NEWER]);
});

test("an Antigravity whose log is gone has the conversation last gone on with in its folder", async () => {
  const { [LOG]: _log, ...rest } = FILES;
  const last = { [`${HOME}/.gemini/antigravity-cli/cache/last_conversations.json`]: JSON.stringify({ "/work/": ANTIGRAVITY }) };

  const { agents } = await savedAgents(machine([terminal("t3", 3, "antigravity")], { files: { ...rest, ...last } }));

  assert.deepEqual(agents.t3, { program: "antigravity", session: ANTIGRAVITY, cwd: "/work" });
});

test("a program whose files fail does not stop the save, which says so", async () => {
  const made = machine(ALL);
  const { listDir } = made.host;
  made.host.listDir = async (path) => {
    if (path.includes(".copilot")) throw new Error("no access");
    return listDir(path);
  };

  const { agents, message } = await savedAgents(made);

  assert.deepEqual([agents.t1?.program, agents.t2, agents.t3?.program], ["codex", undefined, "antigravity"]);
  assert.match(message, /Copilot's sessions could not be read: no access$/u);
});

test("a saved id that is no id never becomes a command", async () => {
  const before = machine(ALL);
  await saveSnapshot(before.host, SETTINGS);
  for (const [path, text] of before.files)
    if (path.startsWith("/state/snapshots/")) before.files.set(path, text.replaceAll(NEWER, "x; rm -rf ~"));
  const after = rebooted(before, SHELLS);

  await restoreSessions(after.host, SETTINGS, { dryRun: false });

  assert.deepEqual(after.sent.map(([address]) => address), ["t2", "t3"]);
});

test("a pane restored before goes on with one session, whichever program each restore was for", () => {
  const script = `hook; claude --resume a-1; copilot --resume=${COPILOT}`;
  assert.deepEqual(resumeArgv(["pwsh", "-Command", script], NEWER, WINDOWS, `codex resume ${NEWER}`), ["pwsh", "-Command", `hook; codex resume ${NEWER}`]);
});
