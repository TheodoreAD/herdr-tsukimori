// Cursor's transcript of a chat, one record into the panel's events (core/session-events.js). Nothing describes the
// file; it was read off chats of the command line program 2026.12.15 on 2026-12-23. It holds what was asked, said and
// called, and neither what a call gave back, nor times but the prompt's, nor the model, tokens or cost. The names of the
// tools beyond Shell, Read and StrReplace are the program's own, and their arguments are assumed.

import { asList, asRecord, pyStr } from "../python.js";
import { shellOf } from "./antigravity.js";

/** @import { SessionEvent } from "../session-events.js" */
/** @import { Json } from "../types.js" */

const TYPED = /<user_query>\n?([\s\S]*?)\n?<\/user_query>/u;
const STAMP =
  /<timestamp>\w+, (\w{3}) (\d{1,2}), (\d{4}), (\d{1,2}):(\d{2}) ([AP])M \(UTC(?:([+-]\d{1,2})(?::(\d{2}))?)?\)<\/timestamp>/u;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** @param {unknown} value @returns {string} */
const text = (value) => (typeof value === "string" ? value : "");

/** @param {Json} args */
const file = (args) => ({ ...args, file_path: args.path ?? args.file_path });

/** @type {Record<string, (args: Json) => [like: string, args: Json]>} its tools, and the one each is drawn as */
const TOOLS = {
  Shell: (args) => [shellOf(text(args.command)), { command: args.command, description: args.description }],
  Read: (args) => ["Read", file(args)],
  Write: (args) => ["Write", { ...file(args), content: args.contents ?? args.content }],
  StrReplace: (args) => ["Edit", file(args)],
  Task: (args) => ["Agent", args],
};

/** @param {string} said a prompt as it is written down @returns {number | null} when it was sent, to the minute */
function sentAt(said) {
  const [, month = "", day, year, hour, minute, half, east = "0", more = "0"] = STAMP.exec(said) ?? [];
  if (!MONTHS.includes(month)) return null;
  const hours = (Number(hour) % 12) + (half === "P" ? 12 : 0);
  const offset = Number(east) * 60 + (east.startsWith("-") ? -1 : 1) * Number(more);
  return Date.UTC(Number(year), MONTHS.indexOf(month), Number(day), hours, Number(minute) - offset) / 1000;
}

/** @param {Json} carry @returns {SessionEvent[]} the calls of before are over: the record after them is there */
function finished(carry) {
  const open = asList(carry.open).map(pyStr);
  carry.open = [];
  return open.map((id) => /** @type {SessionEvent} */ ({ kind: "result", at: null, id, text: "", failed: false }));
}

/** @type {import("../session-events.js").EventReader} */
export function readCursor(record, carry) {
  // Nothing in the file has an id, so what is in it is counted.
  const step = Number(carry.step ?? 0) + 1;
  carry.step = step;
  const parts = asList(asRecord(record.message).content).map(asRecord);
  if (record.role === "user") {
    const said = parts.map((part) => text(part.text)).join("\n");
    const typed = (TYPED.exec(said)?.[1] ?? said).trim();
    const events = finished(carry);
    return typed === "" ? events : [...events, { kind: "prompt", at: sentAt(said), id: `step-${step}`, text: typed }];
  }
  if (record.type === "turn_ended") return finished(carry);
  if (record.role !== "assistant") return [];
  const events = finished(carry);
  /** @type {string[]} */
  const open = [];
  for (const [index, part] of parts.entries()) {
    if (part.type === "text" && text(part.text).trim() !== "") {
      events.push({ kind: "reply", at: null, text: text(part.text) });
    }
    if (part.type !== "tool_use") continue;
    const tool = text(part.name);
    const given = asRecord(part.input);
    const [like, args] = Object.hasOwn(TOOLS, tool) ? (TOOLS[tool]?.(given) ?? [tool, given]) : [tool, given];
    const id = `step-${step}-${index}`;
    open.push(id);
    events.push({ kind: "call", at: null, id, tool, like, args });
  }
  carry.open = open;
  return events;
}
