// What the list and the top row both read about the agents: who runs, what each started, and which questions
// belong to whom.

import { holdsUp, placeQuestions } from "../core/questions.js";
import { liveChildren, parseTerminals, subAgents } from "../core/terminals.js";
import { QUESTIONS_KEY } from "./keys.js";

/** @import { Host } from "./host-type.js" */

/** @param {Host} host */
export function readSessions(host) {
  const listed = host.agents();
  const children = liveChildren(parseTerminals(host.terminals()));
  // A session is on screen when it has a row: its own, or one beneath the agent that started it.
  const onScreen = listed.flatMap((agent) => [
    agent.address,
    ...subAgents(children, agent.address).map((sub) => sub.t.address),
  ]);
  const questions = placeQuestions(host.shared(QUESTIONS_KEY), new Set(onScreen));
  const asking = new Set([...questions.bySession].filter(([, asked]) => holdsUp(asked)).map(([address]) => address));
  return { listed, children, questions, asking };
}
