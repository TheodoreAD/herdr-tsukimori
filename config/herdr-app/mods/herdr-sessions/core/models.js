// The model and the effort a Claude Code session runs on, out of what the status line script saved of it.

import { isRecord } from "../shared/json.js";

/** @typedef {{ model: string, effort: string | null }} AgentModel */

/**
 * @param {string} text a status line input, as Claude Code hands it to the script
 * @returns {AgentModel | undefined} undefined when it names no model, or is not whole
 */
export function modelOf(text) {
  /** @type {unknown} */
  let saved;
  try {
    saved = JSON.parse(text.startsWith("\ufeff") ? text.slice(1) : text);
  } catch (error) {
    if (error instanceof SyntaxError) return undefined; // read while it was being written
    throw error;
  }
  if (!isRecord(saved) || !isRecord(saved.model) || typeof saved.model.id !== "string") return undefined;
  const effort = isRecord(saved.effort) ? saved.effort.level : undefined;
  return { model: saved.model.id, effort: typeof effort === "string" ? effort : null };
}

/**
 * @param {Readonly<Record<string, AgentModel>>} mine what Claude Code's sessions run on, by address
 * @param {unknown} others the same of the other programs' agents, as the session panel published it
 * @param {readonly string[]} agents the addresses of the agents there are: what is published outlives them
 * @returns {Record<string, unknown>}
 */
export function withOthers(mine, others, agents) {
  const known = isRecord(others) ? others : {};
  const theirs = agents.flatMap((address) => (Object.hasOwn(known, address) ? [[address, known[address]]] : []));
  return { ...Object.fromEntries(theirs), ...mine };
}
