// Which model and effort the session in each terminal runs on, for whoever draws agents: the forest
// spirits show it (shared/creature.js). Which session a terminal shows takes a process table, so it is
// looked up only for an agent that is new, and now and then; the rest is one small file per session.

import { modelOf } from "../core/models.js";
import { runningClaudeSessions } from "../shared/claude-files.js";
import { sessionUnder } from "../shared/process-tree.js";
import { readTerminals } from "./herdr-core.js";

/** @import { AgentModel } from "../core/models.js" */
/** @import { Host } from "./host-type.js" */

/** How long the session of a terminal is believed: `/clear` and `/resume` change it. */
export const MATCH_MS = 120_000;
/** How often a new agent is looked for at once. One that is not Claude Code is never found. */
export const TRIES = 3;

/** @param {Host} host */
export function createModels(host) {
  /** @type {Map<string, string>} the session id by the terminal's address */
  let sessions = new Map();
  /** @type {Map<string, number>} how often an agent without a session was looked for */
  const tries = new Map();
  let matchedAt = Number.NEGATIVE_INFINITY;
  /** @type {Map<string, AgentModel>} the last answer for each session, kept while its file is being written */
  const known = new Map();

  async function match() {
    const [terminals, { sessions: running, parents, attached }] = await Promise.all([
      readTerminals(host),
      runningClaudeSessions(host),
    ]);
    sessions = new Map();
    for (const terminal of terminals) {
      if (terminal.state !== "live" || !terminal.pid) continue;
      const session = sessionUnder(running, Number(terminal.pid), parents, attached);
      if (session !== undefined) sessions.set(terminal.address, session.sessionId);
    }
    const current = new Set(sessions.values());
    for (const id of known.keys()) if (!current.has(id)) known.delete(id);
  }

  return {
    /**
     * @param {readonly string[]} agents the addresses of the terminals with an agent in them
     * @returns {Promise<Record<string, AgentModel>>} by address; an agent whose model is not known is left out
     */
    async read(agents) {
      const missing = agents.filter((address) => !sessions.has(address) && (tries.get(address) ?? 0) < TRIES);
      if (missing.length > 0 || host.now() - matchedAt >= MATCH_MS) {
        for (const address of missing) tries.set(address, (tries.get(address) ?? 0) + 1);
        matchedAt = host.now();
        await match();
      }
      /** @type {Record<string, AgentModel>} */
      const models = {};
      for (const [address, id] of sessions) {
        const text = await host.readText(`${host.home}/.cache/claude-status/${id}.json`);
        const model = (text === null ? undefined : modelOf(text)) ?? known.get(id);
        if (model === undefined) continue;
        known.set(id, model);
        models[address] = model;
      }
      return models;
    },
  };
}
