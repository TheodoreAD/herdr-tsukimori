// What waits for the person, as one list: the questions agents put on it, and the agents that stand still at a
// dialog. What holds up work comes first.

import { isRecord, textOrNull, uniqueStrings } from "./json.js";

/** @import { AgentFacts } from "./agents.js" */

/**
 * @typedef {object} Need
 * @property {string} id
 * @property {string} text
 * @property {string} under the line below it: what it holds up, else who asks
 * @property {string} tooltip
 * @property {boolean} urgent whether work stands still for it
 * @property {number | null} at epoch ms
 * @property {string | null} address the agent it leads to; null when that session has no tab
 */

/**
 * @param {Record<string, unknown>} asked one question, as herdr-sessions published it
 * @param {ReadonlySet<string>} open the addresses of the agents that are open
 * @returns {Need | null} null for something that is no question
 */
function fromQuestion(asked, open) {
  const id = textOrNull(asked.id);
  const text = textOrNull(asked.text);
  if (id === null || text === null) return null;
  const blocks = textOrNull(asked.blocks);
  const otherwise = textOrNull(asked.otherwise);
  const file = textOrNull(asked.file);
  const from = textOrNull(asked.from) ?? "an agent";
  const said = textOrNull(asked.address);
  const address = said !== null && open.has(said) ? said : null;
  const choices = uniqueStrings(asked.choices).map(
    (choice, n) => `${n + 1}. ${choice}${asked.recommended === n + 1 ? " (recommended)" : ""}`,
  );
  return {
    id: `question-${id}`,
    text,
    under: blocks === null ? `from ${from}` : `holds up ${blocks}`,
    tooltip: [
      text,
      ...choices,
      ...(blocks === null ? [] : [`Holds up: ${blocks}`]),
      ...(otherwise === null ? [] : [`Without an answer: ${otherwise}`]),
      ...(file === null ? [] : [`Details: ${file}`]),
      address === null ? `From ${from}, which has no tab now. Answer ${id} in any session.` : `From ${from}`,
    ].join("\n"),
    urgent: blocks !== null,
    at: typeof asked.at === "number" ? asked.at : null,
    address,
  };
}

/**
 * @param {unknown} published the questions, in their order
 * @param {readonly AgentFacts[]} agents every open agent
 * @param {{ dialogs: boolean, nameOf: (agent: AgentFacts) => string, since: (address: string) => number | undefined }} how
 *   `dialogs` is false where another list shows the agents that stand still
 * @returns {Need[]}
 */
export function needsYou(published, agents, { dialogs, nameOf, since }) {
  const open = new Set(agents.map((agent) => agent.address));
  const questions = (Array.isArray(published) ? published : [])
    .filter(isRecord)
    .map((asked) => fromQuestion(asked, open))
    .filter((need) => need !== null);
  const waiting = dialogs ? agents.filter((agent) => agent.status === "blocked") : [];
  return [
    ...questions.filter((need) => need.urgent),
    ...waiting.map((agent) => ({
      id: `dialog-${agent.address}`,
      text: nameOf(agent),
      under: "waits at a dialog in its tab",
      tooltip: `${nameOf(agent)}\nIt stands still until you answer in its tab.`,
      urgent: true,
      at: since(agent.address) ?? null,
      address: agent.address,
    })),
    ...questions.filter((need) => !need.urgent),
  ];
}
