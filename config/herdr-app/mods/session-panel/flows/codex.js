// OpenAI Codex's sessions. Nothing Codex writes says which process has a session open: on this version a program in
// the background, shared by all terminals, writes the files. So a terminal's session is the one of its folder that was
// used last, by the prompts in `history.jsonl` and the times the sessions began. Two in one folder cannot be told apart.
// Herdr learns a shell's folder at its prompt, so after `cd there; codex` on one line it still names the old one; then
// the folder's name in the terminal's title, which Codex puts there, says which it is.

import { asRecord } from "../core/python.js";
import { readCodex } from "../core/readers/codex.js";
import { firstLine, PROMPT_CHARS, parseRecord } from "../core/records.js";
import { eventReport, feedAgentEvents, feedEvents } from "../core/session-events.js";
import { newAgent } from "../core/subagents.js";
import { readAppended, TranscriptRewritten } from "../shared/append-reader.js";
import { DataError, HostError } from "../shared/errors.js";
import { beganAt, codexFile, newestCodexFiles, threadOf } from "./codex-files.js";
import { eventCalls, eventFacts } from "./event-program.js";
import { lastLines } from "./last-lines.js";
import { remembered } from "./store.js";
import { dueForRead } from "./transcripts.js";

/** @import { Json, SessionState } from "../core/types.js" */
/** @import { Host } from "./host-type.js" */
/** @import { Found, Program } from "./programs.js" */
/** @import { Store } from "./store.js" */
/** @import { AgentFiles } from "./transcripts.js" */

/** How long which session a folder has is believed. */
export const FOUND_MS = 15_000;
/** How many sessions are looked at: the newest by name, and the last prompts of any. */
const NEWEST_FILES = 12;
const LAST_PROMPTS = 200;
const LOOKED_AT = 24;
const LAST_NAMES = 400;

/** @param {string} path @returns {string} a folder's path as it can be compared: Windows' has two ways to be written */
function comparable(path) {
  const slashed = path.replaceAll("\\", "/").replace(/\/+$/u, "");
  return /^[A-Za-z]:/u.test(slashed) ? slashed.toLowerCase() : slashed;
}

/**
 * The folder's name in a title, without the mark in front of it that says Codex is at work.
 * @param {string | undefined} title
 */
const titled = (title) =>
  (title ?? "")
    .replace(/^[^\p{L}\p{N}._-]+/u, "")
    .trim()
    .toLowerCase();

/**
 * The newest rows of a file that only grows, whole when it is small, which costs no program.
 * @param {Host} host
 * @param {string} name
 * @param {number} count
 * @returns {Promise<Json[]>}
 */
async function newestRows(host, name, count) {
  const path = `${host.home}/.codex/${name}`;
  const text = await host.readText(path);
  const lines = text === null ? await lastLines(host, path, count) : text.split("\n").slice(-count - 1);
  return lines.map(parseRecord).filter((row) => row !== null);
}

/**
 * What a session's first line says, which never changes.
 * @param {Host} host
 * @param {Store} store
 * @param {string} path
 * @returns {Promise<{ folder: string, own: boolean, typed: boolean }>} its folder, whether it is no subagent's, and
 *   whether somebody types in it (`codex exec` is a command's)
 */
function aboutSession(host, store, path) {
  return remembered(store, host.now(), `codex-about:${path}`, Number.POSITIVE_INFINITY, async () => {
    const read = await host.readLines(path, 1);
    if (read.kind !== "lines") throw new DataError(`${path} has no first line yet`);
    const meta = asRecord(parseRecord(read.text.split("\n")[0] ?? "")?.payload);
    const own = !meta.parent_thread_id && typeof meta.source === "string";
    return { folder: comparable(String(meta.cwd ?? "")), own, typed: meta.source !== "exec" };
  });
}

/**
 * @param {Host} host
 * @param {Store} store
 * @param {(folder: string) => boolean} isThere whether a session's folder is the terminal's
 * @returns {Promise<Found | undefined>}
 */
async function findSession(host, store, isThere) {
  /** @type {Map<string, number>} */
  const used = new Map();
  for (const path of await newestCodexFiles(host, NEWEST_FILES)) {
    const id = threadOf(path);
    if (id === "") continue;
    used.set(id, beganAt(id));
    store.transcripts.set(id, path);
  }
  for (const { session_id: id, ts } of await newestRows(host, "history.jsonl", LAST_PROMPTS)) {
    if (typeof id === "string" && typeof ts === "number") used.set(id, Math.max(used.get(id) ?? 0, ts * 1000));
  }
  /** @type {string | undefined} */
  let ran;
  /** @type {string | undefined} */
  let typed;
  for (const [id] of [...used].sort(([, a], [, b]) => b - a).slice(0, LOOKED_AT)) {
    const path = await codexFile(host, store, id);
    if (path === undefined) continue;
    let about;
    try {
      about = await aboutSession(host, store, path);
    } catch (error) {
      if (error instanceof DataError || error instanceof HostError) continue;
      throw error;
    }
    if (!about.own || !isThere(about.folder)) continue;
    if (about.typed) {
      typed = id;
      break;
    }
    ran ??= id;
  }
  const id = typed ?? ran;
  if (id === undefined) return undefined;
  const name = (await newestRows(host, "session_index.jsonl", LAST_NAMES)).findLast(
    (one) => one.id === id,
  )?.thread_name;
  return {
    transcript: await codexFile(host, store, id),
    title: typeof name === "string" && name !== "" ? firstLine(name, PROMPT_CHARS) : null,
  };
}

/** @type {AgentFiles} */
const agents = {
  async list(host, store, state) {
    /** @type {{ name: string, path: string }[]} */
    const files = [];
    for (const id of Object.keys(state?.agents ?? {})) {
      const path = await codexFile(host, store, id);
      if (path !== undefined) files.push({ name: id, path });
    }
    return files;
  },
  async read(host, store, state, _transcript, poll) {
    let grew = false;
    for (const { name, path } of await agents.list(host, store, state, "")) {
      const agent = state.agents[name];
      if (agent === undefined || !dueForRead(agent, agent.running, poll)) continue;
      const { offset, running } = agent;
      try {
        await readAppended(host, path, agent, (lines, placed) =>
          feedAgentEvents(readCodex, state, agent, lines, placed),
        );
      } catch (error) {
        const { call, type } = agent;
        if (error instanceof TranscriptRewritten) state.agents[name] = { ...newAgent(), call, type };
        else if (!(error instanceof HostError || error instanceof DataError)) throw error;
      }
      agent.quiet = agent.offset === offset ? agent.quiet + 1 : 0;
      grew ||= agent.offset !== offset || agent.running !== running;
    }
    return grew;
  },
  whose: async (_host, _file, agent) => ({ call: agent?.call ?? null, running: agent?.running ?? false }),
  report: () => eventReport(readCodex),
};

/** @type {Program} */
export const codex = {
  name: "Codex",
  find: async (host, store, { folder, title }) => {
    const here = comparable(folder ?? "");
    const name = titled(title);
    return remembered(store, host.now(), `codex:${here}:${name}`, FOUND_MS, async () => {
      const found = here === "" ? undefined : await findSession(host, store, (one) => one === here);
      if (found !== undefined || name === "") return found;
      return findSession(host, store, (one) => one.split("/").at(-1)?.toLowerCase() === name);
    });
  },
  locate: codexFile,
  reader: {
    prefix: "codex-",
    id: threadOf,
    feed: (state, lines, placed) => feedEvents(readCodex, state, lines, placed),
    agents,
  },
  calls: () => eventCalls(readCodex),
  facts: (host, store, state) => eventFacts(host, store, state, true),
};
