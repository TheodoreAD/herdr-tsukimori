// Which sessions wait for the user, and which of them a press goes to next. A session waits when its agent is
// blocked or it has an open question on the user's list; one that does both waits once. A question whose
// session has ended has nowhere to go, so it is not counted here (the sidebar lists those).

import { isRecord } from "../shared/json.js";

/** @typedef {{ address: string, status: string }} WaitingAgent what this reads of one of Herdr's agents */

/**
 * @template {WaitingAgent} A
 * @param {readonly A[]} agents in Herdr's order
 * @param {unknown} questions the open ones, as herdr-sessions published them
 * @param {unknown} order the addresses in the order the sidebar shows, as it published them
 * @returns {A[]} those that wait, in the sidebar's order; those it does not name keep Herdr's, after it
 */
export function waitingAgents(agents, questions, order) {
  const asking = new Set(
    (Array.isArray(questions) ? questions : []).flatMap((question) =>
      isRecord(question) && typeof question.address === "string" ? [question.address] : [],
    ),
  );
  const listed = Array.isArray(order) ? order : [];
  /** @param {A} agent */
  const place = (agent) => {
    const at = listed.indexOf(agent.address);
    return at === -1 ? listed.length : at;
  };
  return agents
    .filter((agent) => agent.status === "blocked" || asking.has(agent.address))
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
