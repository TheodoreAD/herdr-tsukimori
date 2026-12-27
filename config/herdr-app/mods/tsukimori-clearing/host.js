// The one file of this mod that imports Herdr's own module (views/creature.js, copied in from shared/, reads
// two settings of its own). It turns what Herdr offers into the plain functions of the Host contract.

import {
  agents,
  checking,
  exec,
  layout,
  nextCommand,
  notify,
  panes,
  props,
  run,
  setShared,
  settings,
  shared,
  spaces,
  terminals,
  theme,
  window,
} from "herdr";
// Herdr's engine names its built-in modules without the `node:` prefix.
// biome-ignore lint/style/useNodejsImportProtocol: see above
import process from "process";

/** @import { Host } from "./flows/host-type.js" */

const EXEC_TIMEOUT_MS = 15_000;

/** @returns {Host} */
export function createHost() {
  return {
    agents: () => agents(),
    spaces: () => spaces(),
    terminals: () => terminals(),
    panes: () => panes(),
    layout: () => layout(),
    run: (name, args) => {
      run(name, args);
    },
    shared: (key) => shared(key),
    setShared: (key, value) => {
      setShared(key, value);
    },
    look: () => {
      const { dark, zoom } = settings();
      return { dark, zoom: zoom || 1 };
    },
    theme: () => theme(),
    // props() is typed `any` by Herdr; it is a record, or nothing.
    props: () => /** @type {Record<string, unknown>} */ (props() ?? {}),
    visible: () => window()?.visible === true,
    now: () => Date.now(),
    nextCommand: () => nextCommand(),
    checking: () => checking(),
    platform: process.platform,
    notify: (note) => {
      notify(note);
    },
    exec: async (command, args) => {
      try {
        const done = await exec(command, args, { timeout: EXEC_TIMEOUT_MS });
        return {
          out: done.stdout.trim(),
          failure: done.code === 0 ? null : done.stderr.trim() || `exit code ${done.code}`,
        };
      } catch (error) {
        return { out: "", failure: error instanceof Error ? error.message : String(error) };
      }
    },
    warn: (message) => console.warn(`tsukimori-clearing: ${message}`),
  };
}
