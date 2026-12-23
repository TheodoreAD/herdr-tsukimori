// What each agent that is not Claude Code runs on, for whoever draws agents: their creatures are chosen by it.
// herdr-sessions says it of Claude Code's; it is here for the others because the panel can find and read their
// sessions. A look costs a process table and the end of a file, so there is one when an agent did something, and
// otherwise seldom.

import { priceStep } from "../core/readers/api-prices.js";
import { DataError, HostError } from "../shared/errors.js";
import { newestCall } from "./status-bar.js";

/** @import { Step } from "../core/readers/api-prices.js" */
/** @import { Host } from "./host-type.js" */
/** @import { Store } from "./store.js" */

/** How long an answer is good for while the agent does nothing: its model can be changed all the same. */
export const LOOK_MS = 120_000;
/** How soon one is looked at again at the most. */
export const AGAIN_MS = 15_000;

/**
 * @typedef {object} OtherAgent
 * @property {string} address
 * @property {string} program Herdr's name of it
 * @property {number} pid the terminal's shell, on this computer
 * @property {string | null} folder
 * @property {string} title
 * @property {number} seq higher when the agent's state changed since
 */

/** @typedef {{ model: string, effort: string | null, step: Step | null }} RunsOn */
/** @typedef {{ program: string, seq: number, at: number, runs: RunsOn | null }} Looked */

/**
 * @param {Host} host
 * @param {Store} store
 * @param {readonly OtherAgent[]} agents
 * @returns {Promise<Record<string, RunsOn>>} by address; one whose model is not known is left out
 */
export async function modelsFlow(host, store, agents) {
  /** @type {Map<string, Looked>} */
  const looked = new Map();
  /** @type {Record<string, RunsOn>} */
  const models = {};
  for (const { address, program, seq, ...terminal } of agents) {
    const kept = store.runsOn.get(address);
    const before = kept?.program === program ? kept : undefined;
    let mine = before ?? { program, seq, at: Number.NEGATIVE_INFINITY, runs: null };
    const age = host.now() - mine.at;
    if (age >= LOOK_MS || (age >= AGAIN_MS && (mine.runs === null || mine.seq !== seq))) {
      mine = { ...mine, seq, at: host.now() };
      try {
        const last = (await newestCall(host, store, program, terminal)).last;
        if (last?.model) mine.runs = { model: last.model, effort: last.effort || null, step: priceStep(last.model) };
      } catch (error) {
        if (!(error instanceof HostError || error instanceof DataError)) throw error;
      }
    }
    looked.set(address, mine);
    if (mine.runs !== null) models[address] = mine.runs;
  }
  store.runsOn = looked;
  return models;
}
