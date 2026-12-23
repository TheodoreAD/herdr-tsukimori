// Save: record every space, tab and split, and the agent's session running in each pane.

import { buildSnapshot, summary } from "../core/snapshot.js";
import { runningClaudeSessions } from "../shared/claude-files.js";
import { formatIso } from "../shared/iso-time.js";
import { readLayoutAndTerminals } from "./herdr-core.js";
import { createOtherAgents } from "./other-agents.js";
import { snapshotsFolder, writeSnapshot } from "./snapshots.js";

/** @import { Host } from "./host-type.js" */
/** @import { OtherAgents } from "./other-agents.js" */
/** @import { Settings } from "../core/settings.js" */

/**
 * @typedef {object} SaveResult
 * @property {"saved" | "unchanged" | "empty"} status
 * @property {string} message one line for the status bar and a toast
 */

/**
 * @param {Host} host
 * @param {Pick<Settings, "stateDir">} settings
 * @param {OtherAgents} [agents] kept from one save to the next, since it remembers what it read
 * @returns {Promise<SaveResult>}
 */
export async function saveSnapshot(host, settings, agents = createOtherAgents(host)) {
  const { doc, terminals } = await readLayoutAndTerminals(host);
  const { sessions, parents, attached } = await runningClaudeSessions(host);
  const others = await agents.read(terminals, parents);
  const now = host.now();
  const taken = formatIso(now, host.utcOffsetMinutes(now));
  const snap = buildSnapshot(doc, terminals, sessions, parents, taken, others.sessions, attached);
  const target = await writeSnapshot(host, snapshotsFolder(host, settings), snap);
  const holds = [summary(snap), ...others.problems].join("; ");
  if (target !== undefined) return { status: "saved", message: `saved ${target}: ${holds}` };
  if (snap.spaces.length === 0) return { status: "empty", message: "no spaces, nothing saved" };
  return { status: "unchanged", message: `unchanged: ${holds}` };
}
