// The questions that wait for the user, from every agent that asked one, with the terminal of the session that
// asked. A settled one is read once and never again; an open one is read each time, since any session may settle it.

import { inOrder, questionOf } from "../core/questions.js";

/** @import { Question } from "../core/questions.js" */
/** @import { ClaudeSession } from "../shared/process-tree.js" */
/** @import { Host } from "./host-type.js" */

/** @typedef {Question & { address: string | null }} Asked `address` is null when the session that asked has no tab */

/** Where the skill keeps them, in the home folder. A mod cannot read $XDG_STATE_HOME. */
export const QUESTIONS_FOLDER = ".local/state/parallel-agents-taudelta/questions";

/** @param {Host} host */
export function createQuestions(host) {
  const folder = `${host.home}/${QUESTIONS_FOLDER}`;
  /** @type {Set<string>} the files of the questions that were settled */
  const settled = new Set();

  return {
    /**
     * @param {ReadonlyMap<string, ClaudeSession>} sessions by terminal address
     * @returns {Promise<Asked[]>} those that hold up work first
     */
    async read(sessions) {
      const addresses = new Map([...sessions].map(([address, session]) => [session.sessionId, address]));
      /** @type {Asked[]} */
      const open = [];
      for (const name of await host.listDir(folder)) {
        if (!name.endsWith(".json") || settled.has(name)) continue;
        const found = questionOf((await host.readText(`${folder}/${name}`)) ?? "");
        if (found.kind === "settled") settled.add(name);
        if (found.kind === "open")
          open.push({ ...found.question, address: addresses.get(found.session ?? "") ?? null });
      }
      return inOrder(open);
    },
  };
}
