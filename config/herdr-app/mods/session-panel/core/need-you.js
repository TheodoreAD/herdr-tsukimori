// Which sessions wait for the user, and which of them a press goes to next. Which ones wait is
// shared/waiting.js; one that is blocked and has a question as well waits once. A question whose
// session has ended has nowhere to go, so it is not counted here (the sidebar lists those).

import { askedBySession, waitsForUser } from "../shared/waiting.js";

/** @typedef {{ address: string, status: string }} WaitingAgent what this reads of one of Herdr's agents */

/**
 * @template {WaitingAgent} A
 * @param {readonly A[]} agents in Herdr's order
 * @param {unknown} questions the open ones, as herdr-sessions published them
 * @param {unknown} order the addresses in the order the sidebar shows, as it published them
 * @returns {A[]} those that wait, in the sidebar's order; those it does not name keep Herdr's, after it
 */
export function waitingAgents(agents, questions, order) {
  const asked = askedBySession(questions);
  const listed = Array.isArray(order) ? order : [];
  /** @param {A} agent */
  const place = (agent) => {
    const at = listed.indexOf(agent.address);
    return at === -1 ? listed.length : at;
  };
  return agents
    .filter((agent) => waitsForUser(agent.status, asked.get(agent.address) ?? []))
    .sort((a, b) => place(a) - place(b));
}

/**
 * @template {{ address: string }} A
 * @param {readonly A[]} waiting
 * @param {string | null} focused the terminal in front
 * @param {string | null} last where the last press went
 * @returns {A | null} the one after the session in front, else after the last one gone to, else the first
 */
export function nextWaiting(waiting, focused, last) {
  if (waiting.length === 0) return null;
  const front = waiting.findIndex((agent) => agent.address === focused);
  const from = front === -1 ? waiting.findIndex((agent) => agent.address === last) : front;
  return waiting[(from + 1) % waiting.length] ?? null;
}
