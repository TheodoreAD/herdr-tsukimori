// The mod's settings: the `settings` block of the installed mod.json, parsed once into one frozen object
// that is handed down. Every problem is collected and reported together; the caller falls back to the
// defaults and says so, because a typo in a setting must not take the sidebar away.
//
//   { "settings": { "pullRequests": true, "agentName": "tab", "git": { "retryAfter": "15s" },
//                   "view": "spaces" } }
//
// `pullRequests` turns the PR badge on or off (off: no `gh` call at all); `agentName` is what an agent
// row is called, its tab's name or the terminal's live title; `git.retryAfter` is how long a failed or
// quiet checkout waits before it is read again; `view` is where the list starts (a view picked on the
// sidebar wins over it for good). `sort.spaces: "recent"` from before there were views starts it on
// "recent" when `view` is not given.

import { ConfigurationError } from "./errors.js";
import { isRecord } from "./json.js";
import { readView, VIEWS } from "./view.js";

/** @import { View } from "./view.js" */

/** @typedef {"priority" | "space" | "main-space" | "project"} AgentsSort */
/** @typedef {Readonly<{ pullRequests: boolean, agentName: "tab" | "title", gitRetryMs: number, view: View, agentsSort: AgentsSort }>} Settings */

export const SPACES_SORTS = /** @type {const} */ (["manual", "recent"]);
export const AGENTS_SORTS = /** @type {const} */ (["priority", "space", "main-space", "project"]);

/** @type {Settings} */
export const DEFAULT_SETTINGS = Object.freeze({
  pullRequests: true,
  agentName: "tab",
  gitRetryMs: 15_000,
  view: "spaces",
  agentsSort: "priority",
});

const UNITS_MS = { ms: 1, s: 1000, m: 60_000, h: 3_600_000 };

/**
 * @param {unknown} value a number of ms, or text such as "450ms", "15s", "2m", "1h"
 * @returns {number | undefined} milliseconds, when it is a positive duration; zero would never wait
 */
export function parseDuration(value) {
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : undefined;
  if (typeof value !== "string") return undefined;
  const match = /^\s*(\d+(?:\.\d+)?)\s*(ms|s|m|h)\s*$/u.exec(value);
  if (match === null) return undefined;
  const unit = UNITS_MS[/** @type {"ms" | "s" | "m" | "h"} */ (match[2])];
  const ms = Math.round(Number(match[1]) * unit);
  return ms > 0 ? ms : undefined;
}

/**
 * @param {Record<string, unknown>} given
 * @param {string} group
 * @param {string[]} issues
 * @returns {Record<string, unknown>} the group's object, or none; a group that is not one is an issue
 */
function groupOf(given, group, issues) {
  const value = given[group];
  if (value === undefined) return {};
  if (isRecord(value)) return value;
  issues.push(`"${group}" must be an object`);
  return {};
}

/**
 * @param {Record<string, unknown>} group
 * @param {string} name the group's name, for the message
 * @param {readonly string[]} known
 * @param {string[]} issues
 */
function refuseUnknown(group, name, known, issues) {
  for (const key of Object.keys(group)) if (!known.includes(key)) issues.push(`"${name}.${key}" is not a setting`);
}

/**
 * @param {unknown} raw the `settings` block of mod.json; undefined or null when there is none
 * @returns {Settings}
 * @throws {ConfigurationError} listing every setting that cannot be used, and every one not known
 */
export function loadSettings(raw) {
  /** @type {string[]} */
  const issues = [];
  const given = raw == null ? {} : raw;
  if (!isRecord(given)) throw new ConfigurationError(['"settings" must be an object']);
  for (const key of Object.keys(given)) {
    if (!["pullRequests", "agentName", "git", "view", "sort"].includes(key)) issues.push(`"${key}" is not a setting`);
  }

  let pullRequests = DEFAULT_SETTINGS.pullRequests;
  if (given.pullRequests !== undefined) {
    if (typeof given.pullRequests === "boolean") pullRequests = given.pullRequests;
    else issues.push('"pullRequests" must be true or false');
  }

  let agentName = DEFAULT_SETTINGS.agentName;
  if (given.agentName !== undefined) {
    if (given.agentName === "tab" || given.agentName === "title") agentName = given.agentName;
    else issues.push('"agentName" must be "tab" or "title"');
  }

  const git = groupOf(given, "git", issues);
  refuseUnknown(git, "git", ["retryAfter"], issues);
  let gitRetryMs = DEFAULT_SETTINGS.gitRetryMs;
  if (git.retryAfter !== undefined) {
    const parsed = parseDuration(git.retryAfter);
    if (parsed === undefined) issues.push('"git.retryAfter" must be a duration such as 15000, "15s" or "1m"');
    else gitRetryMs = parsed;
  }

  const sort = groupOf(given, "sort", issues);
  refuseUnknown(sort, "sort", ["spaces", "agents"], issues);
  let view = DEFAULT_SETTINGS.view;
  if (sort.spaces !== undefined) {
    if (!SPACES_SORTS.some((id) => id === sort.spaces))
      issues.push(`"sort.spaces" must be one of ${SPACES_SORTS.join(", ")}`);
    else if (sort.spaces === "recent") view = "recent";
  }
  if (given.view !== undefined) {
    const named = readView(given.view);
    if (named === null) issues.push(`"view" must be one of ${VIEWS.map(({ id }) => id).join(", ")}`);
    else view = named;
  }
  let agentsSort = DEFAULT_SETTINGS.agentsSort;
  if (sort.agents !== undefined) {
    const found = AGENTS_SORTS.find((id) => id === sort.agents);
    if (found === undefined) issues.push(`"sort.agents" must be one of ${AGENTS_SORTS.join(", ")}`);
    else agentsSort = found;
  }

  if (issues.length > 0) throw new ConfigurationError(issues);
  return Object.freeze({ pullRequests, agentName, gitRetryMs, view, agentsSort });
}
