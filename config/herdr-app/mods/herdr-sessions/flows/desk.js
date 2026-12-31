// The `waiting.json` of every project's decision page, read from where plan-conveyor's desk keeps them.

import { deskCounts } from "../core/desk.js";

/** @import { Host } from "./host-type.js" */

/**
 * @param {Host} host
 * @returns {Promise<import("../shared/desk-count.js").DeskCounts | null>} null where this computer has no desk
 */
export async function readDesk(host) {
  const folder = `${host.home}/.local/state/plan-conveyor/desk`;
  const names = await host.listDir(folder);
  if (names.length === 0) return null;
  // What is not a project's folder, or has no file yet, is passed over.
  const none = () => /** @type {string | null} */ (null);
  const files = await Promise.all(names.map((name) => host.readText(`${folder}/${name}/waiting.json`).catch(none)));
  return deskCounts(files.filter((text) => text !== null));
}
