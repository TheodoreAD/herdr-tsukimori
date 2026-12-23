// What happened in a session, in words that belong to no program. Each program but Claude Code has a reader
// (core/readers/) that turns a line of its files into these events, and here they become the same state Claude
// Code's transcripts do (core/turns.js), so everything after it, from the token sums to the views, is shared.
//
// A tool call is told as the tool of Claude Code's it is like, with that tool's arguments, because the timeline
// already knows how to label, colour and lay those out.

import { parseRecord } from "../shared/json.js";
import { callEntry, endEntry, shownDiff } from "./call-details.js";
import { rowCounts } from "./patch.js";
import { pyStr } from "./python.js";
import { firstLine, PROMPT_CHARS } from "./records.js";
import { newAgent } from "./subagents.js";
import { newCall } from "./tool-calls.js";
import { addReply, atLine, newTurn } from "./turns.js";
import { addTokens } from "./usage.js";

/** @import { Row } from "./patch.js" */
/** @import { Agent, Call, CallAt, Json, Placed, SessionState, Tokens } from "./types.js" */

/**
 * @typedef {object} CallEvent
 * @property {"call"} kind
 * @property {string} id
 * @property {string} tool the program's own name of it
 * @property {string} like the tool of Claude Code's it is drawn as, or its own name when it is like none
 * @property {Json} args the arguments that tool would have
 * @property {Row[]} [rows] the changed lines, of an edit that came as a patch
 */

/**
 * `agent` names the subagent an event belongs to; without it, it is the session's own. "begin" and "end" are of a
 * subagent's work; a session's own need neither, since a prompt begins its turns.
 * @typedef {{ at: number | null, agent?: string } & (
 *   { kind: "folder", path: string }
 *   | { kind: "title", text: string }
 *   | { kind: "prompt", id: string, text: string }
 *   | { kind: "reply", text: string }
 *   | CallEvent
 *   | { kind: "result", id: string, text: string, failed: boolean }
 *   | { kind: "usage", key: string, model: string, effort: string, tokens: Tokens, context: number,
 *       window?: number, cacheExpires?: number | null }
 *   | { kind: "agent", id: string, call: string, type: string, model: string }
 *   | { kind: "begin" }
 *   | { kind: "end" }
 * )} SessionEvent
 */

/**
 * A program's reader: one record of its file into events. `carry` is the reader's own, kept with the state,
 * for what a line can only say together with the ones before it.
 * @typedef {(record: Json, carry: Json) => SessionEvent[]} EventReader
 */

/** Among a state's titles, what a session is called when nothing gave it a name. */
export const FIRST_PROMPT = "first-prompt";

/**
 * An edit of several files is a call for each, `<id>`, `<id>#2`, `<id>#3`, and one result ends them all.
 * @param {string} id
 * @param {number} index from 0
 */
export const partId = (id, index) => (index === 0 ? id : `${id}#${index + 1}`);

/**
 * @param {string} id
 * @param {(id: string) => boolean} known
 * @returns {string[]} the call and its further parts
 */
function parts(id, known) {
  /** @type {string[]} */
  const ids = [];
  for (let index = 0; known(partId(id, index)); index++) ids.push(partId(id, index));
  return ids;
}

/** @param {CallEvent} event @returns {Call} */
function callOf(event) {
  const call = newCall(event.like, event.id, event.args);
  call.tool = event.tool;
  if (event.rows) [call.added, call.removed] = rowCounts(event.rows);
  return call;
}

/**
 * What a subagent did, which is what a turn is but for its prompt and its replies.
 * @param {SessionState} state
 * @param {Agent} agent changed in place
 * @param {SessionEvent} event
 * @param {CallAt | null} at where its record is in the subagent's own file, when it has one
 */
function foldAgent(state, agent, event, at) {
  if (event.kind === "begin") {
    Object.assign(agent, { start: agent.start ?? event.at, ended: false, running: true });
    return;
  }
  agent.end = event.at ?? agent.end;
  if (event.kind === "end") Object.assign(agent, { ended: true, running: false });
  if (event.kind === "reply") agent.report = { at, handed: false };
  if (event.kind === "call") {
    if (at !== null) agent.call_at[event.id] = at;
    agent.tool_index[event.id] = [0, agent.calls.length];
    agent.calls.push(callOf(event));
  } else if (event.kind === "result") {
    for (const id of parts(event.id, (one) => Object.hasOwn(agent.tool_index, one))) {
      const call = agent.calls[agent.tool_index[id]?.[1] ?? -1];
      if (call) Object.assign(call, { done: true, failed: event.failed });
      delete agent.tool_index[id];
    }
  } else if (event.kind === "usage" && !Object.hasOwn(state.counted, event.key)) {
    state.counted[event.key] = 1;
    addTokens(agent.tokens, event.tokens);
    agent.model = event.model || agent.model;
  }
}

/**
 * @param {SessionState} state changed in place
 * @param {SessionEvent} event
 * @param {CallAt | null} at where its record is, when the reader knows
 */
export function foldEvent(state, event, at) {
  if (event.kind === "call" && at !== null) state.call_at[event.id] = at;
  if (event.kind === "agent") {
    const agent = state.agents[event.id] ?? newAgent();
    state.agents[event.id] = agent;
    Object.assign(agent, { call: event.call, type: event.type, model: event.model, start: event.at, running: true });
    return;
  }
  if (event.agent !== undefined) {
    const agent = Object.hasOwn(state.agents, event.agent) ? state.agents[event.agent] : undefined;
    if (agent) foldAgent(state, agent, event, null);
    return;
  }
  if (event.kind === "begin" || event.kind === "end") return;
  if (event.kind === "folder") state.cwd = event.path;
  if (event.kind === "title") state.titles["ai-title"] = event.text;
  if (event.kind === "prompt") {
    state.titles[FIRST_PROMPT] ??= firstLine(event.text, PROMPT_CHARS);
    state.turns.push(newTurn(event.text, event.at, event.id));
    return;
  }
  const turn = state.turns.at(-1);
  if (turn === undefined || event.kind === "folder" || event.kind === "title") return;
  turn.end = event.at ?? turn.end;
  if (event.kind === "reply") addReply(turn, event.text, event.at);
  if (event.kind === "call") {
    const call = callOf(event);
    state.tool_index[event.id] = [state.turns.length - 1, turn.calls.length];
    if (call.kind === "agent") state.agent_calls[event.id] = state.turns.length - 1;
    turn.calls.push(call);
  }
  if (event.kind === "result") {
    for (const id of parts(event.id, (one) => Object.hasOwn(state.tool_index, one))) {
      const [where, which] = state.tool_index[id] ?? [-1, -1];
      const call = state.turns[where]?.calls[which];
      if (call) Object.assign(call, { done: true, failed: event.failed });
      delete state.tool_index[id];
    }
  }
  if (event.kind === "usage" && !Object.hasOwn(state.counted, event.key)) {
    state.counted[event.key] = 1;
    addTokens(turn.tokens, event.tokens);
    const { at: when, model, effort, context, window, cacheExpires } = event;
    state.last = {
      at: when,
      model: model || (state.last?.model ?? ""),
      effort: effort || (state.last?.effort ?? ""),
      context,
      cache_seconds: cacheExpires && when !== null ? Math.max(0, cacheExpires - when) : null,
      ...(window ? { window } : {}),
    };
  }
}

/**
 * Adds lines of a program's session file to `state`.
 * @param {EventReader} read
 * @param {SessionState} state changed in place
 * @param {readonly string[]} lines
 * @param {Placed} [placed] where `lines` are in the file, to remember where each call is
 */
export function feedEvents(read, state, lines, placed) {
  state.carry ??= {};
  for (const [index, line] of lines.entries()) {
    const record = parseRecord(line);
    if (record === null) continue;
    for (const event of read(record, state.carry)) foldEvent(state, event, atLine(placed, index));
  }
}

/**
 * Adds lines of a subagent's own file to what is known of it.
 * @param {EventReader} read
 * @param {SessionState} state changed in place: whose tokens are counted already
 * @param {Agent} agent changed in place
 * @param {readonly string[]} lines
 * @param {Placed} [placed]
 */
export function feedAgentEvents(read, state, agent, lines, placed) {
  agent.carry ??= {};
  for (const [index, line] of lines.entries()) {
    const record = parseRecord(line);
    if (record === null) continue;
    for (const event of read(record, agent.carry)) foldAgent(state, agent, event, atLine(placed, index));
  }
}

/**
 * What a subagent last said, which is its report.
 * @param {EventReader} read
 * @returns {{ feed: (lines: readonly string[]) => void, text: () => string }}
 */
export function eventReport(read) {
  /** @type {Json} */
  const carry = {};
  let report = "";
  return {
    feed(lines) {
      for (const line of lines) {
        const record = parseRecord(line);
        for (const event of record === null ? [] : read(record, carry)) if (event.kind === "reply") report = event.text;
      }
    },
    text: () => report,
  };
}

/**
 * Adds to `found` each wanted call that lines of the file hold, as made and as it came back.
 * @param {EventReader} read
 * @param {Json} carry the reader's, from one piece of the file to the next
 * @param {readonly string[]} lines
 * @param {readonly string[]} wanted
 * @param {boolean} full much more of a long output
 * @param {Record<string, Json>} found changed in place
 */
export function readEventCalls(read, carry, lines, wanted, full, found) {
  for (const line of lines) {
    const record = parseRecord(line);
    if (record === null) continue;
    for (const event of read(record, carry)) {
      if (event.kind === "call" && wanted.includes(event.id)) {
        const entry = callEntry(event.id, event.like, event.args, full);
        entry.tool = event.tool;
        if (event.rows) entry.diff = shownDiff(event.rows, full);
        found[event.id] = entry;
      } else if (event.kind === "result") {
        // Any part may be the one that is open, so all are looked for and not only from the first on.
        for (const [id, entry] of Object.entries(found))
          if (id === event.id || id.startsWith(`${event.id}#`)) endEntry(entry, pyStr(event.text), event.failed, full);
      }
    }
  }
}
