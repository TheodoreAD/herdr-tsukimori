// Whether the work of a session at rest is saved: git is asked about its folder when its turn ends and once a
// minute after. Nobody waits for the answer, since git takes seconds in a large repository, and what git did not
// answer is left out: not known is never the same as nothing to lose.

import { countIn, unsavedIn } from "../core/unsaved.js";
import { HostError } from "../shared/errors.js";

/** @import { Unsaved } from "../core/unsaved.js" */
/** @import { ClaudeSession } from "../shared/process-tree.js" */
/** @import { Host } from "./host-type.js" */

/** How long an answer is believed. */
export const FRESH_MS = 60_000;
const GIT_TIMEOUT_MS = 10_000;

/** @typedef {{ rest: number, folder: string, asked: number, unsaved: Unsaved | null }} Known */

/** @param {Pick<Host, "run" | "now">} host */
export function createUnsaved(host) {
  /** @type {Map<string, Known>} by the terminal's address */
  const known = new Map();
  let asking = false;

  /** @param {string} folder @param {string[]} args @returns {Promise<string | null>} null when git did not answer */
  async function git(folder, args) {
    try {
      // Without the option a status writes the index, and an agent's own git beside it would find it locked.
      const done = await host.run("git", ["--no-optional-locks", "-C", folder, ...args], { timeout: GIT_TIMEOUT_MS });
      return done.code === 0 ? done.stdout : null;
    } catch (error) {
      if (error instanceof HostError) return null;
      throw error;
    }
  }

  /** @param {string} folder @returns {Promise<Unsaved | null>} */
  async function ask(folder) {
    const status = await git(folder, ["status", "--porcelain=v2", "--branch"]);
    if (status === null) return null;
    const { files, commits } = unsavedIn(status);
    if (commits !== null) return { files, commits };
    const count = countIn((await git(folder, ["rev-list", "--count", "HEAD", "--not", "--remotes"])) ?? "");
    return count === null ? null : { files, commits: count };
  }

  /** Asks about one at a time, the one that waits longest. */
  async function askNext() {
    const due = [...known]
      .filter(([, one]) => host.now() - one.asked >= FRESH_MS)
      .toSorted(([, a], [, b]) => a.asked - b.asked)[0];
    if (due === undefined || asking) return;
    const [address, one] = due;
    asking = true;
    try {
      one.asked = host.now();
      const unsaved = await ask(one.folder);
      if (known.get(address) === one) one.unsaved = unsaved;
    } finally {
      asking = false;
    }
  }

  return {
    /**
     * What is known now. The answer to what is asked here comes with a later look.
     * @param {ReadonlyMap<string, ClaudeSession>} sessions by terminal address
     * @param {ReadonlyMap<string, number>} resting those whose turn has ended, each with what stays the same until
     *   the next one does
     * @returns {Record<string, Unsaved>} by address, without those that are not known
     */
    read(sessions, resting) {
      for (const address of known.keys()) if (!resting.has(address)) known.delete(address);
      for (const [address, rest] of resting) {
        const folder = sessions.get(address)?.cwd;
        const before = known.get(address);
        if (!folder) known.delete(address);
        else if (before?.rest !== rest || before.folder !== folder)
          known.set(address, { rest, folder, asked: Number.NEGATIVE_INFINITY, unsaved: null });
      }
      askNext().catch(() => {}); // host.run throws nothing but HostError, which is an answer here
      return Object.fromEntries(
        [...known].flatMap(([address, { unsaved }]) => (unsaved === null ? [] : [[address, unsaved]])),
      );
    },
  };
}
