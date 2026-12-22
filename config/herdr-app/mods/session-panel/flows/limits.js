// Where each program keeps what is left of its limits, and how often that is worth a look. Claude Code, Codex and
// Copilot write theirs down, so theirs are read. Antigravity has to be asked, which takes seconds, goes over the
// network and leaves a log file behind each time: it is asked seldom, never while the bar waits, and what it said
// is kept for the next run.

import {
  antigravityLimits,
  claudeLimits,
  codexLimits,
  copilotLimits,
  isLimits,
  NO_LIMITS,
  programLimits,
} from "../core/limits.js";
import { DataError, HostError } from "../shared/errors.js";
import { completeLines } from "../shared/hc-file.js";
import { newestSaved } from "./facts.js";
import { remembered } from "./store.js";

/** @import { Limits, ProgramLimits } from "../core/limits.js" */
/** @import { Host } from "./host-type.js" */
/** @import { Store } from "./store.js" */

const MINUTE = 60_000;
/** How long an answer is good for while that program runs in Herdr, and while it does not. */
export const CODEX_MS = { running: MINUTE, idle: 10 * MINUTE };
export const COPILOT_MS = MINUTE;
export const ANTIGRAVITY_MS = { running: 15 * MINUTE, idle: 24 * 60 * MINUTE };
const ANTIGRAVITY_TIMEOUT_MS = 20_000;
export const ANTIGRAVITY_KEPT = "antigravity-limits.json";

/** Codex sessions looked at, by when they began: one that was resumed since is not the newest by name. */
const CODEX_FILES = 4;
/** How many of a file's last lines are read, and how many when those say nothing. */
const TAILS = [80, 800];
const TAIL_BYTES = 512 * 1024; // of a file too large to be read by lines

/**
 * The last lines of a file, without reading the rest of it into the mod.
 * @param {Host} host
 * @param {string} path
 * @param {number} count
 * @returns {Promise<string[]>} none when it cannot be read
 */
async function lastLines(host, path, count) {
  // A line past the end of any file: the answer says how many there are.
  const asked = await host.readLines(path, Number.MAX_SAFE_INTEGER);
  if (asked.kind === "too-big") {
    const stat = await host.statFile(path);
    if (stat === undefined) return [];
    const from = Math.max(0, stat.size - TAIL_BYTES);
    return (await host.readFrom(path, from, TAIL_BYTES)).split("\n").slice(-count);
  }
  if (asked.kind !== "past-end") return [];
  /** @type {string[]} */
  const lines = [];
  for (let next = Math.max(1, asked.total - count + 1); next <= asked.total; ) {
    const read = await host.readLines(path, next);
    if (read.kind !== "lines" || read.last < next) break;
    lines.push(...completeLines(read.text).lines);
    next = read.last + 1;
  }
  return lines;
}

/**
 * Codex's newest session files, from the names of its folders (`sessions/2026/12/21/rollout-<time>-<id>.jsonl`).
 * @param {Host} host
 * @returns {Promise<string[]>}
 */
async function newestCodexFiles(host) {
  /** @type {string[]} */
  const files = [];
  /** @param {string} folder @param {number} depth */
  const walk = async (folder, depth) => {
    const names = (await host.listDir(folder)).sort().reverse();
    for (const name of names) {
      if (files.length >= CODEX_FILES) return;
      if (depth === 3) {
        if (name.startsWith("rollout-") && name.endsWith(".jsonl")) files.push(`${folder}/${name}`);
      } else if (/^\d+$/u.test(name)) await walk(`${folder}/${name}`, depth + 1);
    }
  };
  await walk(`${host.home}/.codex/sessions`, 0);
  return files;
}

/** @param {Host} host @returns {Promise<Limits>} */
async function readCodex(host) {
  const files = await newestCodexFiles(host);
  for (const count of TAILS) {
    /** @type {string[]} */
    const lines = [];
    for (const file of files) lines.push(...(await lastLines(host, file, count)));
    const found = codexLimits(lines);
    if (found.windows.length > 0) return found;
  }
  return NO_LIMITS;
}

/** @param {Host} host @returns {string} Copilot's cache folder on this system */
function copilotCache(host) {
  if (host.platform.startsWith("win")) return `${host.home}/AppData/Local/copilot`;
  if (host.platform === "darwin" || host.platform === "macos") return `${host.home}/Library/Caches/copilot`;
  return `${host.home}/.cache/copilot`;
}

/** @param {Host} host @returns {Promise<Limits>} */
async function readCopilot(host) {
  return copilotLimits(await host.readText(`${copilotCache(host)}/copilot-user-cache.json`));
}

/** @param {Host} host @returns {Promise<Limits>} what an earlier run of the mod kept */
async function keptAntigravity(host) {
  try {
    /** @type {unknown} */
    const kept = JSON.parse((await host.readCache(ANTIGRAVITY_KEPT)) ?? "null");
    return isLimits(kept) ? kept : NO_LIMITS;
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof HostError) return NO_LIMITS;
    throw error;
  }
}

/**
 * @param {Host} host
 * @param {Limits} before what was known, which a failed answer leaves as it is
 * @returns {Promise<Limits>} never rejects for a program that is missing or does not answer
 */
async function askAntigravity(host, before) {
  const said = host.now() / 1000;
  /** @type {Limits} */
  let found = { ...before, said };
  try {
    const done = await host.run("agy", ["usage", "--json"], { timeout: ANTIGRAVITY_TIMEOUT_MS });
    if (done.code === 0) found = antigravityLimits(done.stdout, said);
  } catch (error) {
    if (!(error instanceof HostError)) throw error; // not installed, or no answer in time
  }
  try {
    await host.writeCache(ANTIGRAVITY_KEPT, JSON.stringify(found));
  } catch (error) {
    if (!(error instanceof HostError)) throw error; // then the next run asks again
  }
  return found;
}

/**
 * What Antigravity last said, at once. When that is old it is asked again behind the answer, and the next look
 * finds what it said.
 * @param {Host} host
 * @param {Store} store
 * @param {boolean} running
 * @returns {Promise<Limits>}
 */
async function antigravity(host, store, running) {
  const known = store.antigravity ?? (await keptAntigravity(host));
  store.antigravity ??= known;
  const now = host.now();
  const goodFor = running ? ANTIGRAVITY_MS.running : ANTIGRAVITY_MS.idle;
  if (now - (known.said ?? 0) * 1000 >= goodFor) {
    // Kept as a memo so that one that never answers is given up on, and nobody asks twice meanwhile.
    remembered(store, now, "antigravity", 2 * ANTIGRAVITY_TIMEOUT_MS, () => askAntigravity(host, known)).then(
      (found) => {
        store.antigravity = found;
      },
      () => {}, // a fault in the asking is not the bar's: what was known stays
    );
  }
  return store.antigravity;
}

/**
 * @template T
 * @param {Promise<T>} read
 * @param {T} instead
 * @returns {Promise<T>} one program's files that cannot be read do not take the others' limits away
 */
async function orElse(read, instead) {
  try {
    return await read;
  } catch (error) {
    if (error instanceof HostError || error instanceof DataError) return instead;
    throw error;
  }
}

/**
 * @typedef {object} LimitsRequest
 * @property {readonly string[]} [running] the programs that run in Herdr now, by Herdr's names
 * @property {boolean} [askAntigravity] false never starts `agy`
 */

/**
 * The limits of every program that says them.
 * @param {Host} host
 * @param {Store} store
 * @param {LimitsRequest} request
 * @returns {Promise<ProgramLimits[]>}
 */
export async function limitsFlow(host, store, { running = [], askAntigravity: ask = true }) {
  const now = host.now();
  const codexFor = running.includes("codex") ? CODEX_MS.running : CODEX_MS.idle;
  const [saved, codex, copilot, agy] = await Promise.all([
    newestSaved(host, store),
    orElse(
      remembered(store, now, "limits:codex", codexFor, () => readCodex(host)),
      NO_LIMITS,
    ),
    orElse(
      remembered(store, now, "limits:copilot", COPILOT_MS, () => readCopilot(host)),
      NO_LIMITS,
    ),
    ask ? antigravity(host, store, running.includes("antigravity")) : NO_LIMITS,
  ]);
  return programLimits({ claude: claudeLimits(saved, now / 1000), codex, copilot, antigravity: agy }, now / 1000);
}
