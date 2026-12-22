// Sending a plan to an agent, and what to tell the person about how it went.

import { hcFailure, startLine, whyNotNow } from "../core/start.js";
import { HostError } from "../shared/errors.js";

/** @import { Agent } from "../core/start.js" */
/** @import { Host } from "./host-type.js" */

/** @typedef {{ title: string, body: string, level: "warning" | "success" }} Notice */

const SEND_TIMEOUT_MS = 30_000;

/**
 * @param {Host} host
 * @param {Agent | null} agent
 * @param {{ path: string, title: string }} plan
 * @returns {Promise<Notice>}
 */
export async function startPlan(host, agent, plan) {
  const refused = whyNotNow(agent);
  if (agent === null || refused !== null) return { title: "Plan not started", body: refused ?? "", level: "warning" };
  try {
    const done = await host.run("hc", ["send", agent.address, startLine(plan.path)], { timeout: SEND_TIMEOUT_MS });
    if (done.code !== 0) return { title: "Plan not started", body: hcFailure(done), level: "warning" };
  } catch (error) {
    if (!(error instanceof HostError)) throw error;
    return { title: "Plan not started", body: error.message, level: "warning" };
  }
  const name = agent.title || agent.app || agent.address;
  return { title: "Plan started", body: `${plan.title}: sent to ${name}`, level: "success" };
}
