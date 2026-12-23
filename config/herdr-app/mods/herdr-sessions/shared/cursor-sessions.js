// Copy of shared/cursor-sessions.js: edit the source, then run `inv herdr.sync-shared`

// Which chat of Cursor's command line program a terminal has. Cursor's own files do not say which process has a chat, so
// this reads what the hook of config/hooks/cursor_status.py wrote down. Without the hook Herdr does not know of Cursor either.

import { isSessionId } from "./found-session.js";
import { parseRecord } from "./json.js";
import { descendsFrom } from "./process-tree.js";

/** @import { FindHost, FoundSession } from "./found-session.js" */

/** @param {Pick<FindHost, "home">} host */
const notes = (host) => `${host.home}/.local/state/herdr-tsukimori/cursor`;

/** @param {unknown} value @returns {string | null} */
const text = (value) => (typeof value === "string" && value !== "" ? value : null);

/**
 * @param {Pick<FindHost, "home" | "readText">} host
 * @param {string} name of a note, under the hook's folder
 */
const noted = async (host, name) => parseRecord((await host.readText(`${notes(host)}/${name}`)) ?? "");

/**
 * @param {FindHost} host
 * @param {string} id
 * @returns {Promise<string | undefined>} where a chat's transcript is
 */
export async function cursorFile(host, id) {
  const path = text((await noted(host, `chats/${id}.json`))?.transcript);
  return path !== null && (await host.exists(path)) ? path : undefined;
}

/**
 * The chat of a terminal that runs Cursor.
 * @param {FindHost} host
 * @param {number} pid of its shell
 * @param {ReadonlyMap<number, number>} parents the process table
 * @returns {Promise<FoundSession | undefined>}
 */
export async function findCursorSession(host, pid, parents) {
  /** @type {{ chat: string, at: number } | undefined} */
  let newest;
  for (const name of await host.listDir(`${notes(host)}/running`)) {
    const owner = Number(/^(\d+)\.json$/u.exec(name)?.[1]);
    if (!parents.has(owner) || !descendsFrom(owner, pid, parents)) continue;
    const note = await noted(host, `running/${name}`);
    const chat = text(note?.chat);
    const at = typeof note?.at === "number" ? note.at : 0;
    if (chat !== null && isSessionId(chat) && at >= (newest?.at ?? 0)) newest = { chat, at };
  }
  if (newest === undefined) return undefined;
  const known = await noted(host, `chats/${newest.chat}.json`);
  return { id: newest.chat, path: await cursorFile(host, newest.chat), folder: text(known?.folder), name: null };
}
