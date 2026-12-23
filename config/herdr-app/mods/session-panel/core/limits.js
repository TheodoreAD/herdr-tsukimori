// What is left of each program's limits, out of what each says in its own words. Every program answers with the
// same shape, so the bar draws one like another, and one more program is one more entry in PROGRAMS and a
// function here. Only the named fields are looked at: some of these files hold an account's name too.

import { isRecord } from "../shared/json.js";
import { limitsOf } from "./facts.js";
import { asList, asRecord, pyRound } from "./python.js";
import { epochSeconds, parseRecord } from "./records.js";

/** @import { Json } from "./types.js" */

/**
 * One window of a limit.
 * @typedef {object} LimitWindow
 * @property {string} name tells the windows of a program apart
 * @property {number} minutes how long it is
 * @property {number} used percent
 * @property {number} resets epoch seconds
 * @property {string} [of] what it is a limit of, where a program has more than one kind
 */

/**
 * @typedef {object} Limits what a program said, and when
 * @property {LimitWindow[]} windows
 * @property {number | null} said epoch seconds, null when that is not known
 */

/** @typedef {keyof typeof PROGRAMS} ProgramKey */

/**
 * One program's limits as the bar draws them.
 * @typedef {object} ProgramLimits
 * @property {ProgramKey} key Herdr's own name of the program
 * @property {string} name for people
 * @property {string} icon its logo, a path under Herdr's folder
 * @property {boolean} tint whether the logo is one colour, to be drawn in the text's
 * @property {LimitWindow[]} windows
 * @property {number | null} said
 */

/** The programs whose limits are read, in the order they are drawn. */
export const PROGRAMS = /** @type {const} */ ({
  claude: { name: "Claude", icon: "icons/claude.svg", tint: false },
  codex: { name: "Codex", icon: "icons/codex.svg", tint: false },
  copilot: { name: "Copilot", icon: "icons/copilot.svg", tint: true },
  antigravity: { name: "Antigravity", icon: "icons/antigravity.svg", tint: false },
});

const HOUR = 60;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;

/** @type {Limits} */
export const NO_LIMITS = Object.freeze({ windows: [], said: null });

/**
 * @param {number} minutes
 * @returns {string} what people call a window that long: "5 hour", "weekly", "monthly"
 */
export function windowWord(minutes) {
  if (minutes === WEEK) return "weekly";
  if (minutes >= 28 * DAY && minutes <= 31 * DAY) return "monthly";
  if (minutes === DAY) return "daily";
  return minutes > DAY ? `${Math.round(minutes / DAY)} day` : `${Math.round(minutes / HOUR)} hour`;
}

/** @param {number} minutes @returns {boolean} whether a window is counted in hours rather than days */
export const isShortWindow = (minutes) => minutes < DAY;

/** @param {unknown} value @returns {number | null} */
const number = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);

/**
 * @param {number | null} left percent
 * @returns {number} percent used, whole and within bounds
 */
const usedOf = (left) => Math.min(100, Math.max(0, pyRound(100 - (left ?? 100))));

/**
 * @param {Json | null} newest the newest saved status line input of any session
 * @param {number} now epoch seconds
 * @returns {Limits}
 */
export function claudeLimits(newest, now) {
  const found = limitsOf(newest ?? {}, null, now);
  const lengths = /** @type {const} */ ([
    ["five_hour", 5 * HOUR],
    ["seven_day", WEEK],
  ]);
  const windows = lengths.flatMap(([name, minutes]) => {
    const window = found[name];
    return isRecord(window) ? [{ name, minutes, used: Number(window.used), resets: Number(window.resets) }] : [];
  });
  return { windows, said: null };
}

/**
 * The newest limits among the lines of Codex's session files, which it writes down after every reply.
 * @param {readonly string[]} lines of one file or several
 * @returns {Limits}
 */
export function codexLimits(lines) {
  let newest = NO_LIMITS;
  for (const line of lines) {
    if (!line.includes('"rate_limits"')) continue; // most are not, and some are long
    const record = parseRecord(line);
    const limits = asRecord(asRecord(record?.payload).rate_limits);
    const said = epochSeconds(record?.timestamp);
    if (said === null || said <= (newest.said ?? 0)) continue;
    const windows = /** @type {const} */ (["primary", "secondary"]).flatMap((name) => {
      const window = asRecord(limits[name]);
      const [minutes, used, resets] = [window.window_minutes, window.used_percent, window.resets_at].map(number);
      return minutes == null || used == null || resets == null
        ? []
        : [{ name, minutes, used: usedOf(100 - used), resets }];
    });
    if (windows.length > 0) newest = { windows, said };
  }
  return newest;
}

/**
 * What Copilot last heard of its quotas. Of those that run out it is the one with the least left: a free plan
 * counts chats, a paid one premium requests. Completions belong to the editor and are left out.
 * @param {string | null} text its cache file: JSON after a comment
 * @returns {Limits}
 */
export function copilotLimits(text) {
  const body = (text ?? "").replace(/^\s*\/\/.*$/gmu, "");
  const accounts = Object.values(asRecord(parseRecord(body)?.copilotUserCache)).filter(isRecord);
  let newest = NO_LIMITS;
  for (const account of accounts) {
    const said = epochSeconds(account.retrievedAt);
    if (said === null || said <= (newest.said ?? 0)) continue;
    const response = asRecord(account.response);
    const resets = epochSeconds(response.quota_reset_date_utc);
    const left = Object.entries(asRecord(response.quota_snapshots)).flatMap(([name, value]) => {
      const quota = asRecord(value);
      const percent = number(quota.percent_remaining);
      return name === "completions" || quota.unlimited === true || quota.has_quota === false || percent === null
        ? []
        : [percent];
    });
    newest = {
      said,
      windows:
        resets === null || left.length === 0
          ? []
          : [{ name: "month", minutes: MONTH, used: usedOf(Math.min(...left)), resets }],
    };
  }
  return newest;
}

/** @type {Record<string, number>} the names Antigravity has for its windows, in minutes */
const ANTIGRAVITY_WINDOWS = { hourly: HOUR, "5h": 5 * HOUR, daily: DAY, weekly: WEEK, monthly: MONTH };

/**
 * @param {string} text what `agy usage --json` printed
 * @param {number} said epoch seconds, when it was asked
 * @returns {Limits} a window for each group of models that has one
 */
export function antigravityLimits(text, said) {
  const groups = asList(asRecord(asRecord(parseRecord(text)?.command).data).groups).filter(isRecord);
  const windows = groups.flatMap((group) =>
    asList(group.buckets)
      .filter(isRecord)
      .flatMap((bucket) => {
        const left = number(bucket.remaining_fraction);
        const resets = epochSeconds(bucket.reset_time);
        const minutes = ANTIGRAVITY_WINDOWS[String(bucket.window)];
        if (left === null || resets === null || minutes === undefined) return [];
        const of = typeof group.name === "string" ? group.name : "";
        return [{ name: `${of}-${bucket.window}`, minutes, used: usedOf(left * 100), resets, of }];
      }),
  );
  return { windows, said };
}

/**
 * @param {unknown} value
 * @returns {value is Limits} whether it is what a run of this mod kept
 */
export function isLimits(value) {
  return (
    isRecord(value) &&
    number(value.said) !== null &&
    Array.isArray(value.windows) &&
    value.windows.every(
      (window) =>
        isRecord(window) &&
        typeof window.name === "string" &&
        [window.minutes, window.used, window.resets].every((one) => number(one) !== null),
    )
  );
}

/**
 * The programs that have a limit to show, in one order. A window that has reset since says nothing any more.
 * @param {Partial<Record<ProgramKey, Limits>>} found
 * @param {number} now epoch seconds
 * @returns {ProgramLimits[]}
 */
export function programLimits(found, now) {
  return /** @type {ProgramKey[]} */ (Object.keys(PROGRAMS)).flatMap((key) => {
    const { windows, said } = found[key] ?? NO_LIMITS;
    const running = windows.filter((window) => window.resets > now);
    return running.length === 0 ? [] : [{ key, ...PROGRAMS[key], windows: running, said }];
  });
}
