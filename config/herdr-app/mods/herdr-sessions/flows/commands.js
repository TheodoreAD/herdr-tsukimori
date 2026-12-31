// The commands the mod offers, bound to one host and one set of settings. This is the whole surface
// main.js uses: it schedules these and shows what they return, and knows nothing else about saving,
// restoring or naming.

import { ConfigurationError } from "../core/errors.js";
import { inOrder } from "../core/questions.js";
import { loadSettings, SETTINGS_FILE } from "../core/settings.js";
import { createAgentSessions } from "./agent-sessions.js";
import { createClosings } from "./closings.js";
import { readDesk } from "./desk.js";
import { readDrivers } from "./drivers.js";
import { listSnapshots } from "./list.js";
import { createModels } from "./models.js";
import { nameSessions } from "./name-tabs.js";
import { createOtherAgents } from "./other-agents.js";
import { pendingRestore } from "./pending.js";
import { createQuestions } from "./questions.js";
import { noteRestore, restoreSessions } from "./restore.js";
import { saveSnapshot } from "./save.js";
import { createSubagents } from "./subagents.js";
import { createUnsaved } from "./unsaved.js";

/** @import { ReplyQuestion } from "../core/closing.js" */
/** @import { Host } from "./host-type.js" */
/** @import { Asked } from "./questions.js" */
/** @import { Settings } from "../core/settings.js" */
/** @import { ReadState } from "./transcript-reader.js" */

/**
 * Reads herdr-sessions.json from the app's folder. A missing file means the defaults.
 * @param {Host} host
 * @param {string} appFolder
 * @returns {Promise<Settings>}
 * @throws {ConfigurationError} when the file is not JSON or holds a setting that cannot be used
 */
export async function readSettings(host, appFolder) {
  const text = await host.readText(`${appFolder}/${SETTINGS_FILE}`);
  if (text === null) return loadSettings(undefined, host.platform);
  /** @type {unknown} */
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new ConfigurationError([`${SETTINGS_FILE} is not JSON: ${error instanceof Error ? error.message : error}`], {
      cause: error,
    });
  }
  return loadSettings(parsed, host.platform);
}

/**
 * @param {readonly Asked[]} listed the questions on the user's list
 * @param {ReadonlyMap<string, ReplyQuestion>} replies those a session ended its turn with, by address. One
 *   that has a question on the list as well has most likely said the same twice, and the list says it better.
 * @param {readonly string[]} dismissed
 * @returns {(Asked | (ReplyQuestion & { address: string }))[]}
 */
function joinQuestions(listed, replies, dismissed) {
  const asking = new Set(listed.map((question) => question.address));
  const more = [...replies]
    .filter(([address, { id }]) => !asking.has(address) && !dismissed.includes(id))
    .map(([address, question]) => ({ ...question, address }));
  return inOrder([...listed, ...more]);
}

/**
 * @param {Host} host
 * @param {Settings} settings
 */
export function createCommands(host, settings) {
  /**
   * What is known of each transcript (how far it was read, whether it was renamed, its newest lines), kept
   * between runs so a long transcript is read once.
   * @type {Map<string, ReadState>}
   */
  const reads = new Map();
  const others = createOtherAgents(host);
  const agentSessions = createAgentSessions(host, others);
  const models = createModels(host);
  const subagents = createSubagents(host);
  const questions = createQuestions(host);
  const closings = createClosings(host, others);
  const unsaved = createUnsaved(host);
  return {
    /** @returns {ReturnType<typeof saveSnapshot>} */
    save: () => saveSnapshot(host, settings, others),
    /** @param {boolean} force name every session now, not only those due
     * @returns {Promise<string[]>} one line per tab */
    name: (force) => nameSessions(host, settings, reads, { force, dryRun: false }),
    /** @returns {Promise<string[]>} what a restore would do */
    preview: () => restoreSessions(host, settings, { dryRun: true }, others),
    /** @returns {Promise<string[]>} what the restore did */
    restore: async () => {
      const lines = await restoreSessions(host, settings, { dryRun: false }, others);
      await noteRestore(host, settings, lines);
      return lines;
    },
    /** @returns {Promise<number>} what is waiting to be restored, once per boot */
    pending: () => pendingRestore(host, settings, { once: true }, others),
    joinQuestions,
    /**
     * What the other mods are told of each agent's session, and what the user was asked.
     * @param {readonly string[]} agents the addresses of the terminals with an agent in them
     * @param {ReadonlyMap<string, number>} resting those whose turn has ended (core/closing.js)
     * @param {readonly string[]} dismissed the ids of the questions that need no answer
     */
    agents: async (agents, resting, dismissed) => {
      const sessions = await agentSessions.read(agents);
      const replies = await closings.read(sessions, resting, agentSessions.others());
      return {
        models: await models.read(sessions),
        subagents: await subagents.read(sessions),
        questions: joinQuestions(await questions.read(sessions), replies, dismissed),
        unsaved: unsaved.read(sessions, resting),
        drivers: await readDrivers(host, sessions),
      };
    },
    /** @returns {ReturnType<typeof readDesk>} */
    desk: () => readDesk(host),
    /** @returns {Promise<string[]>} */
    list: () => listSnapshots(host, settings),
  };
}
