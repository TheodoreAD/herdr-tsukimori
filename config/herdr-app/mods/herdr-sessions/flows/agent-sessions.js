// Which session the terminal of each agent shows, of Claude Code and of the other programs. That takes a process table, so it is looked up
// for an agent that is new, and now and then; in between, what was found is believed.

import { runningClaudeSessions } from "../shared/claude-files.js";
import { sessionUnder } from "../shared/process-tree.js";
import { readTerminals } from "./herdr-core.js";

/** @import { OtherSession } from "../core/other-programs.js" */
/** @import { ClaudeSession } from "../shared/process-tree.js" */
/** @import { Host } from "./host-type.js" */
/** @import { OtherAgents } from "./other-agents.js" */

/** How long the session of a terminal is believed: `/clear` and `/resume` change it. */
export const MATCH_MS = 120_000;
/** How often a new agent is looked for at once. One of a program that is not known here is never found. */
export const TRIES = 3;

/**
 * @param {Host} host
 * @param {OtherAgents} [agentsOfOthers] who finds the sessions of the other programs; without it there are none
 */
export function createAgentSessions(host, agentsOfOthers) {
  /** @type {Map<string, ClaudeSession>} by the terminal's address */
  let sessions = new Map();
  /** @type {ReadonlyMap<string, OtherSession>} the same for the other programs */
  let others = new Map();
  /** @type {Map<string, number>} how often an agent without a session was looked for */
  const tries = new Map();
  let matchedAt = Number.NEGATIVE_INFINITY;

  /** @returns {Promise<Map<string, ClaudeSession>>} */
  async function match() {
    const [terminals, { sessions: running, parents, attached }] = await Promise.all([
      readTerminals(host),
      runningClaudeSessions(host),
    ]);
    /** @type {Map<string, ClaudeSession>} */
    const found = new Map();
    for (const terminal of terminals) {
      if (terminal.state !== "live" || !terminal.pid) continue;
      const session = sessionUnder(running, Number(terminal.pid), parents, attached);
      if (session !== undefined) found.set(terminal.address, session);
    }
    if (agentsOfOthers !== undefined) others = (await agentsOfOthers.read(terminals, parents)).sessions;
    return found;
  }

  return {
    /** @returns {ReadonlyMap<string, OtherSession>} those of the other programs, as of the last `read` */
    others: () => others,

    /**
     * @param {readonly string[]} agents the addresses of the terminals with an agent in them
     * @returns {Promise<ReadonlyMap<string, ClaudeSession>>} by address
     */
    async read(agents) {
      const missing = agents.filter(
        (address) => !sessions.has(address) && !others.has(address) && (tries.get(address) ?? 0) < TRIES,
      );
      if (missing.length > 0 || host.now() - matchedAt >= MATCH_MS) {
        for (const address of missing) tries.set(address, (tries.get(address) ?? 0) + 1);
        matchedAt = host.now();
        sessions = await match();
      }
      return sessions;
    },
  };
}
