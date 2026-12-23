// What the panel asks for, as one object over a Host. Each method answers with the JSON the view reads:
// what the Python helper printed for the same command, or `{ error }` with the reason. A method never
// rejects, because the one thing the view can do with a failure is say what it was.

import { modelsFlow } from "./agent-models.js";
import { callFlow } from "./calls.js";
import { logRead, SLOW_LOG_MS, watchRead } from "./read-watch.js";
import { sessionFlow } from "./sessions.js";
import { statusFlow } from "./status-bar.js";
import { createStore } from "./store.js";
import { abandonLoads } from "./transcripts.js";

/** @import { Json } from "../core/types.js" */
/** @import { OtherAgent, RunsOn } from "./agent-models.js" */
/** @import { Host } from "./host-type.js" */
/** @import { SessionRequest } from "./sessions.js" */
/** @import { Status, StatusRequest } from "./status-bar.js" */

/**
 * @param {unknown} error
 * @returns {Json}
 */
function failed(error) {
  return { error: error instanceof Error ? error.message : String(error) };
}

/**
 * @param {Host} host
 * @param {{ persistEveryMs?: number, loadBytes?: number }} [options]
 */
export function createPanelService(host, options = {}) {
  const store = createStore(options);
  /** @type {ReturnType<typeof watchRead> | null} the read of the session in flight */
  let reading = null;
  return {
    store,

    /**
     * The prompt timeline of one session.
     * @param {SessionRequest} request
     * @returns {Promise<Json>}
     */
    async session(request) {
      const read = watchRead(host);
      reading = read;
      try {
        return await sessionFlow(read.host, store, request);
      } catch (error) {
        return failed(error);
      } finally {
        // Not this one's any more when it was given up: `lost` has written its line.
        const stillOurs = reading === read;
        if (stillOurs) reading = null;
        if (stillOurs && read.elapsed() >= SLOW_LOG_MS) await logRead(host, read.line("slow"));
      }
    },

    /**
     * The caller has given up on the session's read: keep what it was doing (flows/read-watch.js), and let
     * the next one start afresh.
     * @returns {Promise<void>}
     */
    async lost() {
      const read = reading;
      reading = null;
      abandonLoads(store);
      store.memo.clear(); // one of the answers being made may be what never comes
      if (read !== null) await logRead(host, read.line("lost"));
    },

    /**
     * What the status bar shows of the focused terminal and the account. No transcript is read.
     * @param {StatusRequest} request
     * @returns {Promise<Status | { error: string }>}
     */
    async status(request) {
      try {
        return await statusFlow(host, store, request);
      } catch (error) {
        return { error: error instanceof Error ? error.message : String(error) };
      }
    },

    /**
     * What the agents of the other programs run on.
     * @param {readonly OtherAgent[]} agents
     * @returns {Promise<Record<string, RunsOn>>} by address
     */
    models: (agents) => modelsFlow(host, store, agents),

    /**
     * Tool calls in full.
     * @param {{ id: string, call: readonly string[], full?: boolean, program?: string }} request
     * @returns {Promise<Json>}
     */
    async call(request) {
      try {
        return await callFlow(host, store, request);
      } catch (error) {
        return failed(error);
      }
    },
  };
}
