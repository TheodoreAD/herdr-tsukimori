// OpenAI Codex's session file (`rollout-<time>-<thread>.jsonl`), one record into the panel's events
// (core/session-events.js). A thing done is in it twice: as the model wrote it (`response_item`, where a command is a
// line of script) and as Codex shows it (`event_msg/item_completed`). The second is read here; its items are
// described in openai/codex, codex-rs/protocol/src/items.rs, and were seen in 0.179.0 on 2026-12-23. An item is
// written once it is done, so a command that still runs is not there yet.

import { isRecord } from "../../shared/json.js";
import { splitTextLines } from "../../shared/text.js";
import { unifiedRows } from "../patch.js";
import { asList, asRecord, numeric, pyStr } from "../python.js";
import { epochSeconds } from "../records.js";
import { partId } from "../session-events.js";
import { apiPrice } from "./api-prices.js";

/** @import { Row } from "../patch.js" */
/** @import { SessionEvent } from "../session-events.js" */
/** @import { Json } from "../types.js" */

/** @typedef {{ start: number | null, end: number | null }} Times */

/** @param {unknown} value @returns {string} */
const text = (value) => (typeof value === "string" ? value : "");
/** @param {unknown} ms @returns {number | null} */
const seconds = (ms) => (typeof ms === "number" ? ms / 1000 : null);

/**
 * The text in a list of a message's or a result's parts, whose other kinds are pictures and sound.
 * @param {unknown} parts
 */
const joined = (parts) =>
  asList(parts)
    .map((part) => text(asRecord(part).text))
    .filter((one) => one !== "")
    .join("\n");

/**
 * What a command was for, where Codex could tell: it asks its model for no description, as Claude Code does.
 * @param {unknown} parsed
 * @returns {string}
 */
function purpose(parsed) {
  return asList(parsed)
    .map((one) => {
      const step = asRecord(one);
      if (step.type === "read") return `Read ${text(step.name)}`;
      if (step.type === "list_files") return step.path ? `List ${text(step.path)}` : "List files";
      if (step.type === "search" && step.query) {
        return `Search ${text(step.query)}${step.path ? ` in ${text(step.path)}` : ""}`;
      }
      return "";
    })
    .filter((one) => one !== "")
    .join(", ");
}

/**
 * @param {Json} change
 * @returns {Row[]}
 */
function changedRows(change) {
  if (change.type === "update") return unifiedRows(text(change.unified_diff));
  const sign = change.type === "delete" ? "-" : "+";
  return splitTextLines(text(change.content)).map((line) => /** @type {Row} */ ([sign, line]));
}

/**
 * A call that is done: made and answered in one record.
 * @param {Times} times
 * @param {{ id: string, tool: string, like: string, args: Json, rows?: Row[] }} call
 * @param {{ text: string, failed: boolean }} back
 * @returns {SessionEvent[]}
 */
const done = (times, call, back) => [
  { kind: "call", at: times.start, ...call },
  { kind: "result", at: times.end, id: call.id, ...back },
];

/** @param {Json} item @param {Times} times @returns {SessionEvent[]} */
function command(item, times) {
  const argv = asList(item.command).map(pyStr);
  const program = (argv[0] ?? "").split(/[\\/]/u).at(-1) ?? "";
  // A shell, its options and the script; anything else ran as it stands. PowerShell has `-NoProfile` before
  // `-Command`, so the script is found by the option before it and not by how many words there are.
  const inShell = argv.length >= 3 && /^-(?:l?c|command)$/iu.test(argv.at(-2) ?? "");
  const args = { command: inShell ? argv.at(-1) : argv.join(" "), description: purpose(item.parsed_cmd) };
  const like = /^(pwsh|powershell)(\.exe)?$/iu.test(program) ? "PowerShell" : "Bash";
  const back = { text: text(item.aggregated_output), failed: item.status !== "completed" };
  return done(times, { id: pyStr(item.id), tool: "shell", like, args }, back);
}

/** @param {Json} item @param {Times} times @returns {SessionEvent[]} */
function edits(item, times) {
  const id = pyStr(item.id);
  /** @type {SessionEvent[]} */
  const calls = Object.entries(asRecord(item.changes)).map(([path, value], index) => {
    const change = asRecord(value);
    const args = { file_path: text(change.move_path) || path };
    return {
      kind: "call",
      at: times.start,
      id: partId(id, index),
      tool: "apply_patch",
      like: "Edit",
      args,
      rows: changedRows(change),
    };
  });
  const said = [text(item.stdout), text(item.stderr)].filter((one) => one !== "").join("\n");
  return [...calls, { kind: "result", at: times.end, id, text: said, failed: item.status !== "completed" }];
}

/** @param {Json} item @param {Times} times @returns {SessionEvent[]} */
function searched(item, times) {
  const action = asRecord(item.action);
  const url = text(action.url);
  const found = asList(item.results).map((one) => {
    const { title, url: at } = asRecord(one);
    return [text(title), text(at)].filter((part) => part !== "").join("  ");
  });
  const like = url === "" ? "WebSearch" : "WebFetch";
  const args = url === "" ? { query: text(item.query) || text(action.query) } : { url };
  return done(times, { id: pyStr(item.id), tool: "web_search", like, args }, { text: found.join("\n"), failed: false });
}

/**
 * A subagent's start: the call that made it, and the subagent.
 * @param {Times} times
 * @param {Json} carry
 * @param {{ id: string, thread: string, name: string, prompt: string, model: string }} made
 * @returns {SessionEvent[]}
 */
function spawned(times, carry, made) {
  const seen = asRecord(carry.agents);
  // Codex has two ways to write this down, and a session might hold both.
  if (made.thread === "" || Object.hasOwn(seen, made.thread)) return [];
  carry.agents = { ...seen, [made.thread]: made.id };
  const first = splitTextLines(made.prompt)[0] ?? "";
  const args = { description: first || made.name, prompt: made.prompt, subagent_type: made.name };
  return [
    ...done(times, { id: made.id, tool: "spawn_agent", like: "Agent", args }, { text: "", failed: false }),
    { kind: "agent", at: times.start, id: made.thread, call: made.id, type: made.name, model: made.model },
  ];
}

/** @param {Json} item @param {Times} times @param {Json} carry @returns {SessionEvent[]} */
function collaborated(item, times, carry) {
  const id = pyStr(item.id);
  const tool = text(item.tool);
  const others = asList(item.receiver_agents).map(asRecord);
  if (tool === "spawn_agent") {
    if (item.status === "failed") {
      const args = { description: splitTextLines(text(item.prompt))[0] ?? "", prompt: text(item.prompt) };
      return done(times, { id, tool, like: "Agent", args }, { text: "It could not be started.", failed: true });
    }
    const thread = pyStr(asList(item.receiver_thread_ids)[0] ?? "");
    const name = text(others[0]?.agent_nickname) || text(others[0]?.agent_role);
    return spawned(times, carry, { id, thread, name, prompt: text(item.prompt), model: text(item.model) });
  }
  // Waiting for one and listing them is no work of its own.
  if (tool === "wait" || tool === "list_agents") return [];
  const args = { agent: others.map((one) => text(one.agent_nickname)).join(", "), message: text(item.prompt) };
  return done(times, { id, tool, like: tool, args }, { text: "", failed: item.status === "failed" });
}

/** @param {Json} item @param {Times} times @returns {SessionEvent[]} */
function otherTool(item, times) {
  const id = pyStr(item.id);
  const args = isRecord(item.arguments) ? item.arguments : item.arguments == null ? {} : { input: item.arguments };
  if (item.type === "DynamicToolCall") {
    const back = { text: joined(item.content_items) || text(item.error), failed: item.status !== "completed" };
    return done(times, { id, tool: text(item.tool), like: text(item.tool), args }, back);
  }
  const tool = `mcp__${text(item.server)}__${text(item.tool)}`;
  const result = asRecord(item.result);
  const back = joined(result.content) || text(asRecord(item.error).message);
  const failed = item.status !== "completed" || result.is_error === true || result.isError === true;
  return done(times, { id, tool, like: tool, args }, { text: back, failed });
}

/**
 * @param {Json} item
 * @param {Times} times
 * @param {Json} carry
 * @returns {SessionEvent[]}
 */
function itemEvents(item, times, carry) {
  switch (item.type) {
    case "UserMessage": {
      const said = joined(item.content);
      return said === "" ? [] : [{ kind: "prompt", at: times.start, id: pyStr(item.id), text: said }];
    }
    case "AgentMessage": {
      const said = joined(item.content);
      return said.trim() === "" ? [] : [{ kind: "reply", at: times.end, text: said }];
    }
    case "CommandExecution":
      return command(item, times);
    case "FileChange":
      return edits(item, times);
    case "WebSearch":
      return searched(item, times);
    case "Extension":
      return item.kind === "web.search" ? searched(item, times) : [];
    case "ImageView": {
      const args = { file_path: decodeURI(text(item.path).replace(/^file:\/\/(\/(?=[A-Za-z]:))?/u, "")) };
      return done(times, { id: pyStr(item.id), tool: "view_image", like: "Read", args }, { text: "", failed: false });
    }
    case "McpToolCall":
    case "DynamicToolCall":
      return otherTool(item, times);
    case "CollabAgentToolCall":
      return collaborated(item, times, carry);
    case "SubAgentActivity": {
      if (item.kind !== "started") return [];
      const name = text(item.agent_path).split("/").at(-1) ?? "";
      const thread = pyStr(item.agent_thread_id);
      return spawned(times, carry, { id: pyStr(item.id), thread, name, prompt: "", model: text(item.model) });
    }
    default:
      return [];
  }
}

/**
 * @param {Json} record a `token_usage_record`'s payload: one call to the model
 * @param {number | null} at
 * @param {Json} carry
 * @returns {SessionEvent}
 */
function used(record, at, carry) {
  const usage = asRecord(record.usage);
  const context = numeric(usage.input_tokens ?? 0); // all it was sent, what came from the cache included
  const read = numeric(usage.cached_input_tokens ?? 0);
  const write = numeric(usage.cache_write_input_tokens ?? 0);
  const counts = { in: Math.max(0, context - read - write), write, read, out: numeric(usage.output_tokens ?? 0) };
  const model = text(record.model);
  return {
    kind: "usage",
    at,
    key: pyStr(record.response_id),
    model,
    effort: text(carry.effort),
    tokens: { ...counts, usd: apiPrice(model, counts) },
    context,
    ...(typeof carry.window === "number" ? { window: carry.window } : {}),
  };
}

/** @type {import("../session-events.js").EventReader} */
export function readCodex(record, carry) {
  const at = epochSeconds(record.timestamp);
  const said = asRecord(record.payload);
  if (record.type === "session_meta") return said.cwd ? [{ kind: "folder", at, path: text(said.cwd) }] : [];
  if (record.type === "turn_context") {
    carry.effort = text(said.effort);
    return [];
  }
  if (record.type === "token_usage_record") return [used(said, at, carry)];
  if (record.type !== "event_msg") return [];
  const window = said.model_context_window ?? asRecord(said.info).model_context_window;
  if (typeof window === "number") carry.window = window;
  if (said.type === "task_started") return [{ kind: "begin", at }];
  if (said.type === "task_complete" || said.type === "turn_aborted") return [{ kind: "end", at }];
  if (said.type !== "item_completed") return [];
  const times = { start: seconds(said.started_at_ms) ?? at, end: seconds(said.completed_at_ms) ?? at };
  return itemEvents(asRecord(said.item), times, carry);
}
