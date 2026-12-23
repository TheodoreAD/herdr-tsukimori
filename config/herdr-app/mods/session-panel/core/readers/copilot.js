// GitHub Copilot CLI's `events.jsonl`, one record into the panel's events (core/session-events.js). The records are
// described in github/copilot-sdk's generated session events; the arguments of its own tools are not, and were
// read off a session of 1.0.129 on 2026-12-23, but for those of bash, edit, create, web_search and ask_user, which
// that session did not use and which are assumed. A tool or a record this does not know is no error: the one is
// shown under its own name, the other passed over.

import { isRecord } from "../../shared/json.js";
import { agentPatch } from "../patch.js";
import { asRecord, numeric, pyStr } from "../python.js";
import { epochSeconds } from "../records.js";
import { partId } from "../session-events.js";

/** @import { CallEvent, SessionEvent } from "../session-events.js" */
/** @import { Json } from "../types.js" */

const NANO_CREDITS_PER_USD = 100e9; // it counts in billionths of a credit, and a credit is a cent
const FAILED_COMMAND = /<shellId: \S+ completed with exit code (?!0>)-?\d+>\s*$/u;

/** @param {unknown} value @returns {string | undefined} */
const text = (value) => (typeof value === "string" && value !== "" ? value : undefined);

/** @param {Json} args */
const shell = (args) => ({ command: args.command, description: args.description });
/** @param {Json} args */
const agent = (args) => ({ ...args, subagent_type: args.agent_type, description: args.description ?? args.query });

/** @type {Record<string, [like: string, args: (args: Json) => Json]>} its tools, and the one each is drawn as */
const TOOLS = {
  powershell: ["PowerShell", shell],
  bash: ["Bash", shell],
  view: ["Read", (args) => ({ file_path: args.path })],
  edit: ["Edit", (args) => ({ file_path: args.path, old_string: args.old_str, new_string: args.new_str })],
  create: ["Write", (args) => ({ file_path: args.path, content: args.file_text })],
  rg: ["Grep", (args) => args],
  grep: ["Grep", (args) => args],
  glob: ["Glob", (args) => args],
  web_fetch: ["WebFetch", (args) => args],
  web_search: ["WebSearch", (args) => args],
  task: ["Agent", agent],
  search_code_subagent: ["Agent", agent],
  ask_user: ["AskUserQuestion", (args) => ({ questions: [{ question: args.question }] })],
};

/**
 * @param {Json} data of a `tool.execution_start`
 * @returns {CallEvent[]} a call, or one for each file of a patch
 */
function calls(data) {
  const tool = pyStr(data.toolName);
  const id = pyStr(data.toolCallId);
  const given = data.arguments;
  if (tool === "apply_patch") {
    const patch =
      text(given) ?? Object.values(asRecord(given)).find((value) => text(value)?.includes("*** Begin Patch"));
    return agentPatch(pyStr(patch ?? "")).map(({ path, rows }, index) => {
      return { kind: "call", id: partId(id, index), tool, like: "Edit", args: { file_path: path }, rows };
    });
  }
  const args = isRecord(given) ? given : given == null ? {} : { input: given };
  const known = Object.hasOwn(TOOLS, tool) ? TOOLS[tool] : undefined;
  if (known) return [{ kind: "call", id, tool, like: known[0], args: known[1](args) }];
  return [{ kind: "call", id, tool, like: tool, args }];
}

/**
 * @param {Json} data of a `tool.execution_complete`
 * @returns {SessionEvent[]}
 */
function result(data) {
  const back = asRecord(data.result);
  const said = text(back.content) ?? text(back.detailedContent) ?? text(asRecord(data.error).message) ?? "";
  const failed = data.success === false || FAILED_COMMAND.test(said);
  return [{ kind: "result", at: null, id: pyStr(data.toolCallId), text: said, failed }];
}

/**
 * @param {Json} usage
 * @param {string} key
 * @returns {SessionEvent}
 */
function used(usage, key) {
  const context = numeric(usage.inputTokens ?? 0); // all it was sent, what came from the cache included
  const read = numeric(usage.cacheReadTokens ?? 0);
  const write = numeric(usage.cacheWriteTokens ?? 0);
  const usd = numeric(asRecord(usage.copilotUsage).totalNanoAiu ?? 0) / NANO_CREDITS_PER_USD;
  return {
    kind: "usage",
    at: null,
    key,
    model: pyStr(usage.model ?? ""),
    effort: pyStr(usage.reasoningEffort ?? ""),
    tokens: { in: Math.max(0, context - read - write), write, read, out: numeric(usage.outputTokens ?? 0), usd },
    context,
    window: numeric(usage.maxPromptTokens ?? 0),
    cacheExpires: epochSeconds(usage.cacheExpiresAt),
  };
}

/**
 * @param {Json} record
 * @returns {SessionEvent[]}
 */
function eventsOf(record) {
  const data = asRecord(record.data);
  const key = pyStr(record.id);
  switch (record.type) {
    case "session.start":
    case "session.context_changed": {
      const path = text(asRecord(data.context).cwd) ?? text(data.cwd);
      return path === undefined ? [] : [{ kind: "folder", at: null, path }];
    }
    case "session.title_changed":
      return text(data.title) === undefined ? [] : [{ kind: "title", at: null, text: pyStr(data.title) }];
    case "user.message": {
      // It also writes down what it tells itself, to go on by itself or for a subagent, and says so.
      const said = text(data.content);
      const typed = data.source == null || data.source === "user";
      return said === undefined || !typed || record.agentId ? [] : [{ kind: "prompt", at: null, id: key, text: said }];
    }
    case "assistant.message":
      return text(data.content)?.trim() ? [{ kind: "reply", at: null, text: pyStr(data.content) }] : [];
    case "tool.execution_start":
      return calls(data).map((call) => /** @type {SessionEvent} */ ({ ...call, at: null }));
    case "tool.execution_complete":
      return result(data);
    case "session.usage_record":
      return isRecord(data.usage) ? [used(data.usage, key)] : [];
    case "subagent.started":
      return [
        {
          kind: "agent",
          at: null,
          id: pyStr(record.agentId),
          call: pyStr(data.toolCallId),
          type: pyStr(data.agentType ?? data.agentName ?? ""),
          model: pyStr(data.model ?? ""),
        },
      ];
    case "subagent.completed":
    case "subagent.failed":
      return [{ kind: "agent-end", at: null, id: pyStr(record.agentId) }];
    default:
      return [];
  }
}

/** @type {import("../session-events.js").EventReader} */
export function readCopilot(record) {
  const at = epochSeconds(record.timestamp);
  const whose = text(record.agentId);
  return eventsOf(record).map((event) => ({ ...event, at, ...(whose === undefined ? {} : { agent: whose }) }));
}

/**
 * The fields of its `workspace.yaml` that are one line of text each, which all of those wanted here are.
 * @param {string | null} yaml
 * @returns {Record<string, string>}
 */
export function workspaceFields(yaml) {
  /** @type {Record<string, string>} */
  const fields = {};
  for (const line of (yaml ?? "").split(/\r?\n/u)) {
    const [, name, value] = /^(\w+):\s*(.*?)\s*$/u.exec(line) ?? [];
    if (name === undefined || value === undefined) continue;
    if (/^'.*'$/u.test(value)) fields[name] = value.slice(1, -1).replaceAll("''", "'");
    else if (/^".*"$/u.test(value)) fields[name] = fromJson(value);
    else fields[name] = value;
  }
  return fields;
}

/** @param {string} quoted @returns {string} */
function fromJson(quoted) {
  try {
    return pyStr(JSON.parse(quoted));
  } catch (error) {
    if (error instanceof SyntaxError) return quoted.slice(1, -1);
    throw error;
  }
}
