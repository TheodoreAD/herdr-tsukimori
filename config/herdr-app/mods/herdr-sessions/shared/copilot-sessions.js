// Copy of shared/copilot-sessions.js: edit the source, then run `inv herdr.sync-shared`

// Where GitHub Copilot CLI keeps its sessions, and which one a terminal has: a folder each under
// `~/.copilot/session-state/`, with the events in `events.jsonl`, the name and folder in `workspace.yaml`, and while a
// process has it open a file `inuse.<process id>.lock`, which is how the session of a terminal is found.

import { isSessionId } from "./found-session.js";
import { descendsFrom } from "./process-tree.js";

/** @import { FindHost, FoundSession } from "./found-session.js" */

const EVENTS = "events.jsonl";
const LOCK = /^inuse\.(\d+)\.lock$/u;

/** @param {Pick<FindHost, "home">} host */
const sessionsFolder = (host) => `${host.home}/.copilot/session-state`;

/**
 * @param {FindHost} host
 * @param {string} id
 * @returns {Promise<string | undefined>} where a session's events are
 */
export async function copilotFile(host, id) {
  const path = `${sessionsFolder(host)}/${id}/${EVENTS}`;
  return (await host.exists(path)) ? path : undefined;
}

/**
 * The session of a terminal that runs Copilot.
 * @param {FindHost} host
 * @param {number} pid of its shell
 * @param {ReadonlyMap<number, number>} parents the process table
 * @returns {Promise<FoundSession | undefined>}
 */
export async function findCopilotSession(host, pid, parents) {
  const folder = sessionsFolder(host);
  /** @type {{ found: FoundSession, updated: string } | undefined} */
  let newest;
  for (const id of (await host.listDir(folder)).filter(isSessionId)) {
    const names = await host.listDir(`${folder}/${id}`);
    const owner = names.map((name) => LOCK.exec(name)?.[1]).find((one) => one !== undefined);
    if (owner === undefined || !descendsFrom(Number(owner), pid, parents)) continue;
    // One process can hold two: the one it was started with and the one that was gone on with.
    const fields = workspaceFields(await host.readText(`${folder}/${id}/workspace.yaml`));
    const updated = `${names.includes(EVENTS) ? 1 : 0}${fields.updated_at ?? ""}`;
    if (newest !== undefined && newest.updated >= updated) continue;
    const path = names.includes(EVENTS) ? `${folder}/${id}/${EVENTS}` : undefined;
    newest = { updated, found: { id, path, folder: fields.cwd || null, name: fields.name || null } };
  }
  return newest?.found;
}

/**
 * The fields of its `workspace.yaml` that are one line of text each, which all of those wanted here are.
 * @param {string | null} yaml
 * @returns {Record<string, string>}
 */
export function workspaceFields(yaml) {
  /** @type {Record<string, string>} */
  const fields = {};
  for (const line of (yaml ?? "").split(/\r?\n/u)) {
    const [, name, value] = /^(\w+):\s*(.*?)\s*$/u.exec(line) ?? [];
    if (name === undefined || value === undefined) continue;
    if (/^'.*'$/u.test(value)) fields[name] = value.slice(1, -1).replaceAll("''", "'");
    else if (/^".*"$/u.test(value)) fields[name] = fromJson(value);
    else fields[name] = value;
  }
  return fields;
}

/** @param {string} quoted @returns {string} */
function fromJson(quoted) {
  try {
    return String(JSON.parse(quoted));
  } catch (error) {
    if (error instanceof SyntaxError) return quoted.slice(1, -1);
    throw error;
  }
}
