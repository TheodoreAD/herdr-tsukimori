// Antigravity CLI's `transcript_full.jsonl`, one step of a conversation into the panel's events
// (core/session-events.js). Nothing describes the file; it was read off a conversation of 2026-12-21. The model's step
// names its calls, and each step after it holds what one of them gave back, in their order.

import { diffLines } from "../call-details.js";
import { asList, asRecord, numeric, pyStr } from "../python.js";
import { epochSeconds } from "../records.js";
import { apiPrice } from "./api-prices.js";

/** @import { Row } from "../patch.js" */
/** @import { SessionEvent } from "../session-events.js" */
/** @import { Json } from "../types.js" */

const POWERSHELL = /\$env:|(?:^|[\s;|({])[A-Z][a-z]+-[A-Z]\w+/u; // a cmdlet's name, such as Get-Content
const EFFORT = /^(.+)-(minimal|low|medium|high|xhigh|max)$/u;

/** @param {unknown} value @returns {string} */
const text = (value) => (typeof value === "string" ? value : "");

/** @param {Json} edit */
const replaced = (edit) => ({ old_string: text(edit.Target), new_string: text(edit.Replacement) });

/** @type {Record<string, (args: Json) => [like: string, args: Json, rows?: Row[]]>} its tools, and the one each is drawn as */
const TOOLS = {
  // It does not say which shell runs a command.
  run_command: (args) => [
    POWERSHELL.test(text(args.CommandLine)) ? "PowerShell" : "Bash",
    { command: args.CommandLine, description: args.toolSummary },
  ],
  read_file: (args) => ["Read", { file_path: args.Path, from: args.StartLine, to: args.EndLine }],
  search_web: (args) => ["WebSearch", args],
  write_file: (args) => ["Write", { file_path: args.Path, content: args.Content }],
  // What the subagent does is in a conversation of its own, which is not read: the call says what it was asked.
  invoke_subagent: (args) => ["Agent", { description: args.Role, prompt: args.Prompt, subagent_type: args.TypeName }],
  edit_file: (args) => {
    const edits = asList(args.Edits).map((edit) => replaced(asRecord(edit)));
    if (edits.length === 0) return ["Edit", { file_path: args.Path, ...replaced(args) }];
    return ["Edit", { file_path: args.Path }, diffLines("Edit", { edits })];
  },
};

/** @param {string} content what the user sent, which comes with notes of the program's own @returns {string} */
const asked = (content) => (/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/u.exec(content)?.[1] ?? content).trim();

/** @param {string} content a result, under the times it was made at @returns {string} */
const given = (content) => content.replace(/^(?:(?:Created|Completed) At: [^\n]*\n)+/u, "");

/** @type {import("../session-events.js").EventReader} */
export function readAntigravity(record, carry) {
  const at = epochSeconds(record.created_at);
  const step = pyStr(record.step_index);
  const content = text(record.content);
  if (record.type === "USER_INPUT") {
    const said = asked(content);
    return said === "" ? [] : [{ kind: "prompt", at, id: `step-${step}`, text: said }];
  }
  if (record.type === "GENERIC") {
    const [id, ...others] = asList(carry.waiting);
    carry.waiting = others;
    if (typeof id !== "string") return [];
    const failed = typeof record.exit_code === "number" && record.exit_code !== 0;
    return [{ kind: "result", at, id, text: given(content), failed }];
  }
  if (record.type !== "PLANNER_RESPONSE") return [];
  /** @type {SessionEvent[]} */
  const events = [];
  const [, name, effort] = EFFORT.exec(text(record.model)) ?? [undefined, text(record.model), ""];
  const fresh = numeric(record.input_tokens ?? 0); // without what came from the cache, unlike the other programs
  const read = numeric(record.cache_read_tokens ?? 0);
  const counts = { in: fresh, write: 0, read, out: numeric(record.output_tokens ?? 0) };
  const tokens = { ...counts, usd: apiPrice(name ?? "", counts) };
  const key = `step-${step}`;
  events.push({ kind: "usage", at, key, model: name ?? "", effort: effort ?? "", tokens, context: fresh + read });
  if (content.trim() !== "") events.push({ kind: "reply", at, text: content });
  carry.waiting = asList(record.tool_calls).map((value, index) => {
    const call = asRecord(value);
    const tool = text(call.name);
    const id = `step-${step}.${index + 1}`;
    const known = Object.hasOwn(TOOLS, tool) ? TOOLS[tool] : undefined;
    const [like, args, rows] = known ? known(asRecord(call.args)) : [tool, asRecord(call.args)];
    events.push({ kind: "call", at, id, tool, like, args, ...(rows ? { rows } : {}) });
    return id;
  });
  return events;
}
