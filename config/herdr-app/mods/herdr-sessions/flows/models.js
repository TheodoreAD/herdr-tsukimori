// Which model and effort each agent's session runs on, for whoever draws agents: the forest spirits show it
// (shared/creature.js). It is one small file per session, which the status line script writes.

import { modelOf } from "../core/models.js";

/** @import { AgentModel } from "../core/models.js" */
/** @import { ClaudeSession } from "../shared/process-tree.js" */
/** @import { Host } from "./host-type.js" */

/** @param {Host} host */
export function createModels(host) {
  /** @type {Map<string, AgentModel>} the last answer for each session, kept while its file is being written */
  let known = new Map();
  return {
    /**
     * @param {ReadonlyMap<string, ClaudeSession>} sessions by terminal address
     * @returns {Promise<Record<string, AgentModel>>} by address; an agent whose model is not known is left out
     */
    async read(sessions) {
      /** @type {Map<string, AgentModel>} */
      const now = new Map();
      /** @type {Record<string, AgentModel>} */
      const models = {};
      for (const [address, { sessionId }] of sessions) {
        const text = await host.readText(`${host.home}/.cache/claude-status/${sessionId}.json`);
        const model = (text === null ? undefined : modelOf(text)) ?? known.get(sessionId);
        if (model === undefined) continue;
        now.set(sessionId, model);
        models[address] = model;
      }
      known = now;
      return models;
    },
  };
}
