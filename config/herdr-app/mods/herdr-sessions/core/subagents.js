// What Claude Code writes down of a subagent: a small `<id>.meta.json` beside its transcript, which gains
// `"finished": true` at its end, however it ends, unless the whole program goes down with it, and loses it
// again when the subagent is resumed.

import { parseIsoInstant } from "../shared/iso-time.js";
import { isRecord } from "../shared/json.js";

/**
 * @typedef {object} Subagent
 * @property {string} id
 * @property {string} name
 * @property {string | null} model as Claude Code names it, or an alias; null when it runs on its session's
 * @property {string | null} effort null when nothing says
 */

export const META = ".meta.json";

/**
 * @param {string} text
 * @returns {Record<string, unknown>} empty when it is not a whole object
 */
function parsed(text) {
  try {
    const found = /** @type {unknown} */ (JSON.parse(text));
    return isRecord(found) ? found : {};
  } catch (error) {
    if (error instanceof SyntaxError) return {}; // read while it was being written
    throw error;
  }
}

/**
 * @param {string} id
 * @param {string} text its `.meta.json`
 * @returns {{ finished: boolean, subagent: Subagent }}
 */
export function subagentOf(id, text) {
  const said = parsed(text);
  const name = typeof said.description === "string" && said.description !== "" ? said.description : said.agentType;
  return {
    finished: said.finished === true,
    subagent: {
      id,
      name: typeof name === "string" ? name : "subagent",
      model: typeof said.model === "string" && said.model !== "inherit" ? said.model : null,
      effort: typeof said.effort === "string" ? said.effort : null,
    },
  };
}

/**
 * @param {string} text the start of its transcript
 * @returns {number | undefined} when its first record was written, epoch milliseconds
 */
export function beganAt(text) {
  const stamp = parsed(text.split("\n", 1)[0] ?? "").timestamp;
  try {
    return typeof stamp === "string" ? parseIsoInstant(stamp) : undefined;
  } catch (error) {
    if (error instanceof RangeError) return undefined; // not a time
    throw error;
  }
}
