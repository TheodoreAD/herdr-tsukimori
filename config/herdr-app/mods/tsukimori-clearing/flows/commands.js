// The mod's commands. The layout holds the mod twice, the gate and the scene, and Herdr does not say
// which of the shown copies hears a command. So both listen, and whichever hears it does it, once: a
// module's state is one for all copies.

import { createDecide } from "./decide.js";
import { MODE_KEY, toggle } from "./toggle.js";

/** @import { Host } from "./host-type.js" */

const SAME_MS = 100; // the same command within this time is the other copy hearing it too
const last = { command: "", at: Number.NEGATIVE_INFINITY };
const wish = { stag: false };
/** @type {ReturnType<typeof createDecide> | undefined} */
let decide;

/** The decision page, one for all copies, so that two that hear a press open one window. @param {Host} host */
export function decisions(host) {
  decide ??= createDecide(host);
  return decide;
}

/** @param {Host} host */
export function openDecisions(host) {
  decisions(host)
    .open()
    .catch((error) => host.warn(`decide: ${error instanceof Error ? error.message : String(error)}`));
}

/**
 * @param {Host} host
 * @param {string} command
 */
export function handle(host, command) {
  const now = host.now();
  if (command === last.command && now - last.at < SAME_MS) return;
  last.command = command;
  last.at = now;
  if (command === "toggle") toggle(host);
  if (command === "clearing" || command === "festival") {
    host.setShared(MODE_KEY, command);
    toggle(host, true);
  }
  if (command === "decide") openDecisions(host);
  if (command === "stag") {
    wish.stag = true;
    toggle(host, true);
  }
}

/** Whether somebody has called the stag since the last time this was asked. */
export function stagCalled() {
  const called = wish.stag;
  wish.stag = false;
  return called;
}

/**
 * Waits for commands as long as the mod is there.
 * @param {Host} host
 * @param {() => void} done after each one
 */
export async function listen(host, done) {
  for (;;) {
    const command = await host.nextCommand();
    try {
      handle(host, command);
    } catch (error) {
      // One command that fails must not end the loop.
      host.warn(`${command}: ${error instanceof Error ? error.message : String(error)}`);
    }
    done();
  }
}
