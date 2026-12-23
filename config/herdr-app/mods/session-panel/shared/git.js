// Copy of shared/git.js: edit the source, then run `inv herdr.sync-shared`

// Asking git about a folder, for a mod that shows what git knows and has nothing to say when git does not
// answer. The caller's Host starts the program; nothing here imports Herdr.

import { HostError } from "./errors.js";

/** The one thing this asks of a Host. */
/** @typedef {{ run: (command: string, args: string[], options?: { timeout?: number }) => Promise<{ code: number, stdout: string }> }} GitHost */

const GIT_TIMEOUT_MS = 30_000;

/**
 * Git's answer about a folder, or nothing when it is in no repo, git is missing or it takes too long.
 * @param {GitHost} host
 * @param {string} folder
 * @param {...string} args
 * @returns {Promise<string>}
 */
export async function git(host, folder, ...args) {
  try {
    const done = await host.run("git", ["-c", "core.quotepath=false", "-C", folder, ...args], {
      timeout: GIT_TIMEOUT_MS,
    });
    return done.code === 0 ? done.stdout : "";
  } catch (error) {
    if (error instanceof HostError) return "";
    throw error;
  }
}
