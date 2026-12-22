// Cases for the settings block of mod.json and the durations it takes. No Node imports: QuickJS loads
// this file.

/** @import { GoldenCase } from "../../golden-runner.js" */

const DEFAULTS = { pullRequests: true, agentName: "tab", gitRetryMs: 15000, view: "spaces", notices: [] };
const GONE = '"sort.agents" does nothing: the orders it named are gone, and agents are listed by who needs you';

/** @type {GoldenCase[]} */
export const cases = [
  { name: "a number is milliseconds", fn: "parseDuration", args: [400], expect: 400 },
  { name: "text with ms", fn: "parseDuration", args: ["400ms"], expect: 400 },
  { name: "text with seconds", fn: "parseDuration", args: ["15s"], expect: 15000 },
  { name: "a fraction of a second", fn: "parseDuration", args: ["1.5s"], expect: 1500 },
  { name: "minutes, with spaces around", fn: "parseDuration", args: [" 2m "], expect: 120000 },
  { name: "hours are a unit", fn: "parseDuration", args: ["1h"], expect: 3600000 },
  { name: "zero would never wait, so it is not a duration", fn: "parseDuration", args: [0], expect: null },
  { name: "a negative number is not one", fn: "parseDuration", args: [-5], expect: null },
  { name: "a unit is required in text", fn: "parseDuration", args: ["10"], expect: null },
  { name: "words are not a duration", fn: "parseDuration", args: ["soon"], expect: null },
  { name: "a boolean is not a duration", fn: "parseDuration", args: [true], expect: null },

  { name: "no settings are the defaults", fn: "loadSettings", args: [null], expect: DEFAULTS },
  { name: "an empty block is the defaults", fn: "loadSettings", args: [{}], expect: DEFAULTS },
  {
    name: "every setting can be given",
    fn: "loadSettings",
    args: [{ pullRequests: false, agentName: "title", git: { retryAfter: "1m" }, sort: { spaces: "recent" } }],
    expect: { pullRequests: false, agentName: "title", gitRetryMs: 60000, view: "recent", notices: [] },
  },
  { name: "the list starts on the view named", fn: "loadSettings", args: [{ view: "waiting" }], expect: { ...DEFAULTS, view: "waiting" } },
  { name: "a view named wins over the old order", fn: "loadSettings", args: [{ view: "spaces", sort: { spaces: "recent" } }], expect: DEFAULTS },
  { name: "the old order by activity starts the list on Recent", fn: "loadSettings", args: [{ sort: { spaces: "recent" } }], expect: { ...DEFAULTS, view: "recent" } },
  { name: "the old order of the user's own is where it starts anyway", fn: "loadSettings", args: [{ sort: { spaces: "manual" } }], expect: DEFAULTS },
  { name: "a view that is none is refused, naming the three", fn: "loadSettings", args: [{ view: "agents" }], expect: { issues: ['"view" must be one of spaces, recent, waiting'] } },
  { name: "one setting leaves the rest at their defaults", fn: "loadSettings", args: [{ git: { retryAfter: "1m" } }], expect: { ...DEFAULTS, gitRetryMs: 60000 } },
  { name: "pullRequests must be a boolean", fn: "loadSettings", args: [{ pullRequests: "yes" }], expect: { issues: ['"pullRequests" must be true or false'] } },
  { name: "agentName is tab or title", fn: "loadSettings", args: [{ agentName: "pane" }], expect: { issues: ['"agentName" must be "tab" or "title"'] } },
  { name: "a retry that is not a duration is refused", fn: "loadSettings", args: [{ git: { retryAfter: "soon" } }], expect: { issues: ['"git.retryAfter" must be a duration such as 15000, "15s" or "1m"'] } },
  { name: "an unknown spaces sort is refused, naming the choices", fn: "loadSettings", args: [{ sort: { spaces: "name" } }], expect: { issues: ['"sort.spaces" must be one of manual, recent'] } },
  { name: "the old order of the agents is taken, says it is gone, and leaves the other settings", fn: "loadSettings", args: [{ agentName: "title", sort: { agents: "project" } }], expect: { ...DEFAULTS, agentName: "title", notices: [GONE] } },
  { name: "and is said with the other problems", fn: "loadSettings", args: [{ agentName: "x", sort: { agents: "space" } }], expect: { issues: ['"agentName" must be "tab" or "title"', GONE] } },
  { name: "a setting that does not exist is named", fn: "loadSettings", args: [{ combined: false }], expect: { issues: ['"combined" is not a setting'] } },
  { name: "a key that does not exist inside a group is named", fn: "loadSettings", args: [{ git: { retry_after: "15s" } }], expect: { issues: ['"git.retry_after" is not a setting'] } },
  { name: "a group that is not an object is refused", fn: "loadSettings", args: [{ git: 5 }], expect: { issues: ['"git" must be an object'] } },
  { name: "settings that are not an object are refused", fn: "loadSettings", args: [[1]], expect: { issues: ['"settings" must be an object'] } },
  {
    name: "every problem is reported together",
    fn: "loadSettings",
    args: [{ pullRequests: 1, agentName: "x", nope: 1 }],
    expect: { issues: ['"nope" is not a setting', '"pullRequests" must be true or false', '"agentName" must be "tab" or "title"'] },
  },
];
