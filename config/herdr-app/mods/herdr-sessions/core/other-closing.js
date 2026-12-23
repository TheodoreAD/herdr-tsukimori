// The reply a turn of Codex, Copilot or Antigravity ended with, from the end of its file, as core/closing.js has it for
// Claude Code. Each writes other records; what is asked in the reply is found the same way for all.

import { isRecord, parseRecord } from "../shared/json.js";
import { stripSpace, textOf } from "../shared/text.js";
import { moment } from "./transcript.js";

/** @import { Closing } from "./closing.js" */
/** @import { OtherProgram } from "./other-programs.js" */

/** @typedef {Record<string, unknown>} Json */
/** @typedef {{ id: unknown, text: string } | "none" | undefined} Said the reply, "none" when the turn did not end with
 *   one, and undefined for a record that does not say */

/** @param {unknown} value @returns {Json} */
const record = (value) => (isRecord(value) ? value : {});
/** @param {unknown} value */
const holds = (value) => Array.isArray(value) && value.length > 0;

/** @type {Record<OtherProgram, (one: Json) => Said>} what one record says of how the last turn ended */
const READERS = {
  codex(one) {
    const said = record(one.payload);
    if (one.type !== "event_msg") return undefined;
    if (said.type === "task_complete") return { id: said.turn_id, text: textOf(said.last_agent_message) };
    return said.type === "task_started" || said.type === "turn_aborted" ? "none" : undefined;
  },
  copilot(one) {
    if (one.agentId) return undefined; // a subagent's
    const said = record(one.data);
    if (one.type === "assistant.message") {
      if (holds(said.toolRequests)) return "none";
      return { id: one.id, text: textOf(said.content) };
    }
    return one.type === "user.message" || String(one.type).startsWith("tool.") ? "none" : undefined;
  },
  antigravity(one) {
    if (one.type === "PLANNER_RESPONSE") {
      if (holds(one.tool_calls)) return "none";
      return { id: `step-${textOf(one.step_index)}-${textOf(one.created_at)}`, text: textOf(one.content) };
    }
    return one.type === "USER_INPUT" || one.type === "GENERIC" ? "none" : undefined;
  },
};

/**
 * @param {OtherProgram} program
 * @param {readonly string[]} lines the end of its session's file
 * @returns {Closing | null} null when the last turn did not end with a reply, or has not ended
 */
export function otherClosingOf(program, lines) {
  for (const line of lines.toReversed()) {
    const one = parseRecord(line);
    if (one === null) continue; // the first line of a tail is cut
    const said = READERS[program](one);
    if (said === undefined) continue;
    if (said === "none" || typeof said.id !== "string") return null;
    const text = stripSpace(said.text);
    return text === "" ? null : { id: said.id, at: moment({ timestamp: one.timestamp ?? one.created_at }), text };
  }
  return null;
}
