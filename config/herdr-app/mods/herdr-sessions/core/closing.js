// The question a session ended its turn with. A reply that closes with one looks to Herdr like finished work, and
// the agent is not told to put it on the user's list, so it is read out of the end of the transcript.

import { isRecord } from "../shared/json.js";
import { cut, squeeze, stripSpace, textOf } from "../shared/text.js";
import { moment, typed } from "./transcript.js";

/** @import { Question } from "./questions.js" */

export const TITLE_CHARS = 120;
export const TEXT_CHARS = 600;
const MARKS = ['"type":"assistant"', '"type":"user"', '"queued_command"'];
/** A question mark that ends a sentence: not the one in a link. */
const ASKS = /\?["'”’)*_\]]*(?=\s|$)/gu;
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s/u;

/** @typedef {{ id: string, at: number, text: string }} Closing the reply a turn ended with; `at` 0 for no time */

/**
 * @param {string} line
 * @returns {Record<string, unknown> | null} a record of a conversation, a subagent's too, else null
 */
function parsedLine(line) {
  if (!MARKS.some((mark) => line.includes(mark))) return null;
  try {
    const record = /** @type {unknown} */ (JSON.parse(line));
    return isRecord(record) ? record : null;
  } catch (error) {
    if (error instanceof SyntaxError) return null; // the first line of a tail is cut
    throw error;
  }
}

/**
 * @param {string} line
 * @returns {Record<string, unknown> | null} a record of the session's own conversation, else null
 */
function recordOf(line) {
  const record = parsedLine(line);
  return record?.isSidechain ? null : record;
}

/** @param {Record<string, unknown>} record @returns {Record<string, unknown>[]} */
function blocksOf(record) {
  const content = isRecord(record.message) ? record.message.content : undefined;
  return Array.isArray(content) ? content.filter(isRecord) : [];
}

/** @param {Record<string, unknown>} record @returns {boolean} whether it says that the user stopped the agent */
function isInterruption(record) {
  const content = isRecord(record.message) ? record.message.content : undefined;
  const said = typeof content === "string" ? [content] : blocksOf(record).map((block) => textOf(block.text));
  return said.some((text) => text.startsWith("[Request interrupted"));
}

/**
 * Whether an agent was stopped and has done nothing since. For a subagent nothing else says so: only one that ends by
 * itself is marked as finished.
 * @param {readonly string[]} lines the end of its transcript
 * @returns {boolean}
 */
export function wasStopped(lines) {
  for (const line of lines.toReversed()) {
    const record = parsedLine(line);
    if (record?.type === "user" || record?.type === "assistant") return isInterruption(record);
  }
  return false;
}

/**
 * The last thing said in a session, if it was the agent's reply. Read from the end, so only a few of the lines
 * are parsed. What Claude Code notes after a reply, the output of a `/command` included, is passed over.
 * @param {readonly string[]} lines the end of its transcript
 * @returns {Closing | null} null when the last thing was not a reply: a prompt, a tool, an interruption
 */
export function closingOf(lines) {
  for (let i = lines.length - 1; i >= 0; i--) {
    const record = recordOf(lines[i] ?? "");
    if (record === null) continue;
    const blocks = blocksOf(record);
    if (record.type === "assistant") {
      const stop = isRecord(record.message) ? record.message.stop_reason : undefined;
      if (stop === "tool_use" || blocks.some((block) => block.type === "tool_use")) return null;
      const said = blocks.filter((block) => block.type === "text").map((block) => textOf(block.text));
      const text = stripSpace(said.join("\n\n"));
      if (text === "") continue; // its thinking is a record of its own
      return typeof record.uuid === "string" ? { id: record.uuid, at: moment(record), text } : null;
    }
    if (typed(record) !== undefined || blocks.some((block) => block.type === "tool_result")) return null;
    if (isInterruption(record)) return null;
  }
  return null;
}

/** @param {string} text one line without the marks of Markdown */
const plain = (text) =>
  squeeze(text.replace(/\[([^\]]*)\]\([^)]*\)/gu, "$1").replace(/\*\*|__|`|^\s*(?:#+|>|[-*+]|\d+[.)])\s+/gmu, ""));

/**
 * The question a reply closes with: one in its last paragraph, or in the paragraph before a list at its end.
 * One further up was asked and answered in passing. An offer ("Want me to …?") is a question too.
 * @param {string} reply
 * @returns {{ title: string, text: string } | null} the last sentence that asks, and all of the closing
 */
export function askedIn(reply) {
  const paragraphs = reply
    .replace(/```[\s\S]*?(?:```|$)/gu, "")
    .split(/\n[ \t]*\n/u)
    .filter((one) => stripSpace(one) !== "" && !one.trimStart().startsWith("|"));
  let first = paragraphs.length - 1;
  while (first > 0 && LIST_ITEM.test(paragraphs[first] ?? "")) first -= 1;
  const closing = paragraphs.slice(Math.max(0, first)).join("\n\n");
  // A question mark inside code asks nothing. Blanked and not removed, so that places stay the same.
  const prose = closing.replace(/`[^`\n]*`/gu, (code) => code.replaceAll("?", " "));
  const mark = [...prose.matchAll(ASKS)].at(-1);
  if (mark === undefined) return null;
  const end = mark.index + mark[0].length;
  const before = prose.slice(0, mark.index);
  const start = Math.max(before.lastIndexOf("\n"), ...[". ", "! ", "? ", ": "].map((stop) => before.lastIndexOf(stop)));
  return {
    title: cut(plain(closing.slice(start + 1, end)), TITLE_CHARS),
    text: cut(plain(closing), TEXT_CHARS),
  };
}

/** @typedef {Question & { reply: true }} ReplyQuestion one that is on nobody's list */

/**
 * @param {Closing} closing
 * @returns {ReplyQuestion | null} null when it asks nothing
 */
export function questionInReply(closing) {
  const asked = askedIn(closing.text);
  if (asked === null) return null;
  return {
    id: `reply-${closing.id}`,
    title: asked.title,
    text: asked.text,
    choices: [],
    recommended: null,
    blocks: null,
    otherwise: null,
    from: null,
    file: null,
    at: closing.at === 0 ? null : closing.at,
    reply: true,
  };
}

/**
 * @typedef {object} AgentAtWork what is read of one of Herdr's agents
 * @property {string} address
 * @property {string} status
 * @property {number | null} since when its state last changed; looking at a done one leaves it
 * @property {number} seq higher when it changed more recently, for a machine that says no time
 */

/**
 * The agents whose turn has ended and whose reply is for the user. One that another agent started answers to
 * that agent, which passes on what the user has to decide.
 * @param {readonly AgentAtWork[]} agents
 * @param {readonly unknown[]} terminals as Herdr lists them: `parent` says who started one
 * @returns {Map<string, number>} by address, something that stays the same until its next turn ends
 */
export function restingAgents(agents, terminals) {
  const here = new Set(agents.map((agent) => agent.address));
  const started = new Set(
    terminals.flatMap((one) =>
      isRecord(one) && typeof one.parent === "string" && here.has(one.parent) ? [one.address] : [],
    ),
  );
  return new Map(
    agents
      .filter(({ address, status }) => (status === "idle" || status === "done") && !started.has(address))
      .map(({ address, since, seq }) => [address, since ?? seq]),
  );
}
