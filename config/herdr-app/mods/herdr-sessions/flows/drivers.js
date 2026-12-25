// Who drives each open session, for the mods that offer to close one.

import { whoseIs } from "../core/drivers.js";

/** @import { ClaudeSession } from "../shared/process-tree.js" */
/** @import { Host } from "./host-type.js" */

/** @typedef {{ own: true } | { own: false, name: string | null, here: boolean }} Driven `here` is whether the driver still runs */

/** Where the skill keeps a record for each, in the home folder. A mod cannot read $XDG_STATE_HOME. */
export const RECORDS_FOLDER = ".local/state/parallel-agents-taudelta/sessions";

/**
 * Read each time, since a record changes when a session is handed over or taken back.
 * @param {Pick<Host, "home" | "readText">} host
 * @param {ReadonlyMap<string, ClaudeSession>} sessions by terminal address
 * @returns {Promise<Record<string, Driven>>} by address, for every session
 */
export async function readDrivers(host, sessions) {
  const running = new Set([...sessions.values()].map((session) => session.sessionId));
  /** @type {Record<string, Driven>} */
  const found = {};
  for (const [address, { sessionId }] of sessions) {
    if (!/^[\w-]+$/u.test(sessionId)) continue;
    const whose = whoseIs(await host.readText(`${host.home}/${RECORDS_FOLDER}/${sessionId}.json`));
    found[address] =
      whose.kind === "own"
        ? { own: true }
        : { own: false, name: whose.name, here: whose.driver !== null && running.has(whose.driver) };
  }
  return found;
}
