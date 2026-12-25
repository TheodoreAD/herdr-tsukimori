// The one file of this mod that imports Herdr's own module (views/creature.js, copied in from shared/, reads
// two settings of its own). It turns what Herdr offers into the plain functions of the Host contract.

import {
  agents,
  checking,
  layout,
  nextCommand,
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

/** @import { Host } from "./flows/host-type.js" */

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
    warn: (message) => console.warn(`tsukimori-clearing: ${message}`),
  };
}
