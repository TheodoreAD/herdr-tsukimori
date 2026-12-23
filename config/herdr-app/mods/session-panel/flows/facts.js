// What the status line shows of a session, read from the machine: git's answer for the session's
// folder, the versions of the toolchains it has project files for, and what a status line script saved
// of what Claude Code told it. The facts move while the transcript stands still, so they are read at
// every poll, but git's answer is kept for a few seconds and the toolchains' for minutes: starting
// four programs every few seconds to learn that nothing changed is the cost this saves.

import {
  buildFacts,
  gitFacts,
  limitsOf,
  newestWithLimits,
  parseSnapshot,
  runtimeVersions,
  TOOLCHAINS,
} from "../core/facts.js";
import { pyStr, truthy } from "../core/python.js";
import { claudeFolders } from "../shared/claude-files.js";
import { HostError } from "../shared/errors.js";
import { git } from "../shared/git.js";
import { remembered } from "../shared/remembered.js";

/** @import { Json, SessionState } from "../core/types.js" */
/** @import { Host } from "./host-type.js" */
/** @import { Store } from "./store.js" */

export const GIT_MS = 10_000;
export const TOOLCHAIN_MS = 5 * 60_000;
export const SNAPSHOT_MS = 30_000;
const VERSION_TIMEOUT_MS = 5000;

/**
 * @param {Host} host
 * @param {string} folder
 * @returns {Promise<Json>}
 */
async function vcsOf(host, folder) {
  const status = await git(host, folder, "status", "--porcelain=v2", "--branch");
  const quick = gitFacts(status, "");
  const stat = Number(quick.dirty) > 0 ? await git(host, folder, "diff", "--shortstat", "HEAD") : "";
  return gitFacts(status, stat);
}

/**
 * The versions a folder's own files call for: its virtual environment's Python, and each toolchain it has
 * a project file for.
 * @param {Host} host
 * @param {string} folder
 * @returns {Promise<Json>}
 */
async function runtimesOf(host, folder) {
  const pyvenv = await host.readText(`${folder}/.venv/pyvenv.cfg`).catch(/** @returns {null} */ () => null);
  /** @type {Record<string, string | null>} */
  const outputs = {};
  for (const { name, markers, command } of TOOLCHAINS) {
    let present = false;
    for (const marker of markers) present ||= await host.exists(`${folder}/${marker}`);
    if (!present) continue;
    try {
      const done = await host.run(command[0] ?? "", command.slice(1), { cwd: folder, timeout: VERSION_TIMEOUT_MS });
      outputs[name] = done.stdout;
    } catch (error) {
      if (!(error instanceof HostError)) throw error;
      outputs[name] = null; // not installed, or it did not answer in time
    }
  }
  return runtimeVersions(pyvenv, outputs);
}

/** More saved inputs than this are not read. Names say nothing of age, so a running session's go first. */
export const SNAPSHOT_FILES = 200;

/**
 * @param {Host} host
 * @returns {Promise<Set<string>>} the ids of the sessions Claude Code keeps a record of
 */
async function recordedSessions(host) {
  const folder = claudeFolders(host).sessions;
  /** @type {Set<string>} */
  const ids = new Set();
  for (const name of await host.listDir(folder)) {
    if (name.endsWith(".json"))
      ids.add(pyStr(parseSnapshot((await host.readText(`${folder}/${name}`)) ?? "").sessionId));
  }
  return ids;
}

/**
 * What a status line script saved of the newest session of any, for the account's limits. The folder is
 * listed and each file read through the app's own file calls, with no program started; which one is
 * newest comes from what they say (`newestWithLimits`), since the mod cannot ask for a file's time.
 * @param {Host} host
 * @param {string} folder
 * @returns {Promise<Json | null>}
 */
async function newestSnapshot(host, folder) {
  let names = (await host.listDir(folder)).filter((name) => name.endsWith(".json"));
  if (names.length > SNAPSHOT_FILES) {
    const recorded = await recordedSessions(host);
    /** @param {string} name */
    const rank = (name) => (recorded.has(name.slice(0, -".json".length)) ? 0 : 1);
    names = names.sort((a, b) => rank(a) - rank(b)).slice(0, SNAPSHOT_FILES);
  }
  /** @type {Json[]} */
  const snapshots = [];
  for (const name of names) snapshots.push(parseSnapshot((await host.readText(`${folder}/${name}`)) ?? ""));
  return newestWithLimits(snapshots);
}

/** @param {Host} host @returns {string} where a status line script saves what Claude Code told it */
export const savedFolder = (host) => `${host.home}/.cache/claude-status`;

/**
 * @param {Host} host
 * @param {Store} store
 * @returns {Promise<Json | null>} the newest saved input of any session, looked for every half minute
 */
export function newestSaved(host, store) {
  return remembered(store, host.now(), "snapshot", SNAPSHOT_MS, () => newestSnapshot(host, savedFolder(host)));
}

/** @param {string} folder @returns {string} the same for every way its path is written */
const plainFolder = (folder) => folder.replaceAll("\\", "/").replace(/(?<=.)\/$/u, "");

/**
 * @param {Host} host
 * @param {Store} store
 * @param {string} folder
 * @returns {Promise<Json>} git's answer for the folder, kept for a few seconds however the path is written
 */
export function vcsAt(host, store, folder) {
  return remembered(store, host.now(), `git:${plainFolder(folder)}`, GIT_MS, () => vcsOf(host, folder));
}

/**
 * @param {Host} host
 * @param {Store} store
 * @param {string} folder
 * @returns {Promise<Json>} the versions of the toolchains the folder's project uses, looked for every few minutes
 */
export function runtimesAt(host, store, folder) {
  return remembered(store, host.now(), `runtimes:${plainFolder(folder)}`, TOOLCHAIN_MS, () => runtimesOf(host, folder));
}

/**
 * What the status line shows of a session, less its folder, which the sidebar names.
 * @param {Host} host
 * @param {Store} store
 * @param {SessionState} state
 * @param {string} session
 * @returns {Promise<Json>}
 */
export async function readFacts(host, store, state, session) {
  const said = parseSnapshot((await host.readText(`${savedFolder(host)}/${session}.json`)) ?? "");
  const now = host.now();
  const newest = truthy(said.rate_limits) ? null : await newestSaved(host, store);
  const windows = limitsOf(said, newest, now / 1000);
  const folder = state.cwd;
  const vcs = folder ? await vcsAt(host, store, folder) : {};
  const runtimes = folder ? await runtimesAt(host, store, folder) : {};
  return buildFacts(state, said, windows, vcs, runtimes);
}
