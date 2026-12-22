// What a popup of this mod asks of the lists. A popup is another copy of the mod, so it writes one shared
// value, and the lists read it when they draw.

import { isRecord } from "./json.js";

/**
 * @typedef {object} Request
 * @property {"new-project" | "move-up" | "move-down" | "to-project"} what
 * @property {number} at when it was asked, epoch ms: what tells one request from the next
 * @property {string} [space] the space to move; with "new-project", the one to move into what is made
 * @property {string} [project] where "to-project" moves it
 */

/** How old a request may be and still be carried out: an older one is from before. */
export const ASKED_MS = 5000;

/**
 * @param {unknown} value what shared state holds, whatever it is
 * @param {number} now epoch ms
 * @returns {Request | null} the request in it, when it is whole and fresh
 */
export function readRequest(value, now) {
  if (!isRecord(value)) return null;
  const { what, at, space, project } = value;
  if (typeof at !== "number" || now - at > ASKED_MS) return null;
  const moved = typeof space === "string" ? space : undefined;
  if (what === "new-project") return moved === undefined ? { what, at } : { what, at, space: moved };
  if (moved === undefined) return null;
  if (what === "move-up" || what === "move-down") return { what, at, space: moved };
  return what === "to-project" && typeof project === "string" ? { what, at, space: moved, project } : null;
}
