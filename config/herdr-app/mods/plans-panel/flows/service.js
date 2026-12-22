// What the panel asks for, over a Host. It never rejects, because the one thing the view can do with a
// failure is say what it was.

import { plansFlow } from "./plans.js";

/** @import { Host } from "./host-type.js" */
/** @import { Retired } from "./plans.js" */
/** @import { Plans } from "../views/types.js" */

/** @param {Host} host */
export function createPlansService(host) {
  /** @type {Retired} */
  const retired = new Map();
  return {
    /**
     * The open plans of the repo a folder is in, or the words for why there are none.
     * @param {{ cwd: string, limit?: number }} request
     * @returns {Promise<{ data?: Plans, message?: string }>}
     */
    async plans(request) {
      try {
        const said = await plansFlow(host, retired, request);
        if (said.error) return { message: String(said.error) };
        return { data: /** @type {Plans} */ (/** @type {unknown} */ (said)) };
      } catch (error) {
        return { message: error instanceof Error ? error.message : String(error) };
      }
    },
  };
}
