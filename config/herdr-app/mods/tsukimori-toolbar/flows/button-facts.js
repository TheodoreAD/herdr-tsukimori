// What the toolbar has to read from disk about its buttons: the title a panel's mod gives itself, for a button
// the layout leaves without a label, and whether the file a button depends on is there.
//
// The toolbar asks, and not the panel, because a panel that is not on show does not run: it could never say
// that its button should appear.

import { unnamedPanels } from "../core/buttons.js";
import { ToolbarError } from "../core/errors.js";
import { isRecord } from "../core/json.js";

/** @import { Button } from "../core/buttons.js" */
/** @import { Host } from "./host-type.js" */

/** How often a file that is missing is looked for again, in ms. One that is there is not looked at again. */
export const FILES_EVERY_MS = 60_000;

/** @param {string} path */
const slashes = (path) => path.replaceAll("\\", "/");

/**
 * The titles of the mods whose panels have a button with no label. A mod that cannot be read, or says no
 * title, is left out, and its button keeps its id.
 * @param {Host} host
 * @param {readonly Button[]} buttons
 * @returns {Promise<Record<string, string>>} by button id
 */
export async function readTitles(host, buttons) {
  /** @type {Record<string, string>} */
  const titles = {};
  for (const [id, mod] of Object.entries(unnamedPanels(buttons, host.layout()))) {
    try {
      const manifest = JSON.parse((await host.readText(`${slashes(host.appHome())}/mods/${mod}/mod.json`)) ?? "{}");
      if (isRecord(manifest) && typeof manifest.title === "string") titles[id] = manifest.title;
    } catch (error) {
      if (!(error instanceof SyntaxError) && !(error instanceof ToolbarError)) throw error;
      host.warn(`${mod}'s title could not be read (${error.message})`);
    }
  }
  return titles;
}

/**
 * Looks for the files the buttons depend on and adds those that are there to `found`. The first time one is
 * missing, the person is told what would bring its button back, if the layout says; never again after that,
 * since they may not want it.
 * @param {Host} host
 * @param {readonly Button[]} buttons
 * @param {Set<string>} found the files known to exist, as the layout writes them; added to
 * @returns {Promise<{ changed: boolean, missing: boolean }>} whether `found` grew, and whether any is still missing
 */
export async function lookForFiles(host, buttons, found) {
  let changed = false;
  let missing = false;
  for (const { id, label, whenFile, hint } of buttons) {
    if (whenFile === undefined || found.has(whenFile)) continue;
    if (await fileExists(host, whenFile.replace(/^~(?=\/)/u, slashes(host.home())))) {
      found.add(whenFile);
      changed = true;
      continue;
    }
    missing = true;
    if (hint === undefined || host.recall(`hinted:${id}`) !== null) continue;
    host.keep(`hinted:${id}`, "yes");
    host.notify({ title: `${label} button hidden`, body: hint, level: "info" });
  }
  return { changed, missing };
}

/**
 * @param {Host} host
 * @param {string} path
 * @returns {Promise<boolean>}
 */
async function fileExists(host, path) {
  try {
    return (await host.readText(path)) !== null;
  } catch (error) {
    if (!(error instanceof ToolbarError)) throw error;
    return true; // only a file that is not there answers null: one that cannot be read (too long) is there
  }
}
