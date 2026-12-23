// Cursor's chats across a reboot, found by what its hook wrote down. The ids are invented.
import assert from "node:assert/strict";
import test from "node:test";
import { otherSessionOf, resumedWith } from "../../../config/herdr-app/mods/herdr-sessions/core/other-programs.js";
import { resumeArgv } from "../../../config/herdr-app/mods/herdr-sessions/core/resume.js";
import { createOtherAgents } from "../../../config/herdr-app/mods/herdr-sessions/flows/other-agents.js";
import { memoryFileAccess } from "../support/memory-files.js";
import { createFakeHost, createMemoryFiles } from "./support/fake-host.js";

const HOME = "/home/test";
const NOTES = `${HOME}/.local/state/herdr-tsukimori/cursor`;
const OLD = "11111111-2222-3333-4444-555555555555";
const NEW = "22222222-3333-4444-5555-666666666666";
/** @param {string} id */
const fileOf = (id) => `${HOME}/.cursor/projects/steady/agent-transcripts/${id}/${id}.jsonl`;
/** @param {string} id @param {string | null} transcript */
const chat = (id, transcript) => ({ [`${NOTES}/chats/${id}.json`]: JSON.stringify({ chat: id, folder: "/work/tide", transcript }) });
/** @param {number} pid @param {string} id @param {number} at */
const running = (pid, id, at) => ({ [`${NOTES}/running/${pid}.json`]: JSON.stringify({ chat: id, at }) });

/** @param {Record<string, string>} files */
function agents(files) {
  const fs = createMemoryFiles(files);
  const { host } = createFakeHost({ ...memoryFileAccess(fs.files), readText: fs.readText, listDir: fs.listDir, exists: fs.exists });
  return createOtherAgents(host);
}
const TERMINAL = { address: "t1", state: "live", pid: 5, argv: ["pwsh"], cwd: "/work", title: "", status: { app: "cursor", state: "done" } };
const PARENTS = new Map([[5, 1], [50, 5], [60, 1]]);

test("a terminal's chat is the newest one that a process under its shell has", async () => {
  const found = await agents({
    ...chat(OLD, fileOf(OLD)),
    ...chat(NEW, fileOf(NEW)),
    ...running(50, NEW, 10),
    ...running(60, OLD, 99), // in another terminal
    ...running(70, OLD, 99), // of a process that is gone
    [`${NOTES}/running/50.json.1.tmp`]: "{",
  }).read([TERMINAL], PARENTS);

  assert.deepEqual(found, { sessions: new Map([["t1", { program: "cursor", session: NEW, cwd: "/work/tide" }]]), problems: [] });
});

test("without the hook's notes there is no chat, and that is no problem", async () => {
  assert.deepEqual(await agents({}).read([TERMINAL], PARENTS), { sessions: new Map(), problems: [] });
});

test("a chat can be gone on with while its transcript is there", async () => {
  const files = { ...chat(OLD, null), ...chat(NEW, fileOf(NEW)), [fileOf(NEW)]: "{}\n" };
  const saved = [OLD, NEW].map((session) => ({ program: "cursor", session }));
  assert.deepEqual(await agents(files).existing(saved), new Set([NEW]));
});

test("it is brought back with its own command, which the next restore replaces", () => {
  const env = { platform: "win32", shell: null };
  const once = resumeArgv(["pwsh", "-Command", "hook"], OLD, env, `cursor-agent --resume ${OLD}`);
  assert.equal(resumedWith(once, "cursor"), OLD);
  assert.equal(resumeArgv(once, NEW, env, `cursor-agent --resume ${NEW}`).at(-1), `hook; cursor-agent --resume ${NEW}`);
  assert.equal(otherSessionOf({ program: "cursor", session: "x; rm -rf" }), undefined);
});
