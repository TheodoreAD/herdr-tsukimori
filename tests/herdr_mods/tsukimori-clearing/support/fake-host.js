// A world for the clearing: spaces, agents and a layout, and what the mod did to them.

/** @typedef {import("../../../../config/herdr-app/mods/tsukimori-clearing/core/meadow.js").AgentFacts} AgentFacts */
/** @typedef {import("../../../../config/herdr-app/mods/tsukimori-clearing/core/meadow.js").SpaceFacts} SpaceFacts */
/** @typedef {import("../../../../config/herdr-app/mods/tsukimori-clearing/flows/host-type.js").Host} Host */
/** @typedef {{ id: string, hidden?: boolean, children?: Block[] }} Block */

/**
 * @param {string} address
 * @param {string} space
 * @param {Partial<AgentFacts>} [more]
 * @returns {AgentFacts}
 */
export const agent = (address, space, more = {}) => ({
  address,
  space,
  tab: `tab-${address}`,
  pane: `pane-${address}`,
  title: `agent ${address}`,
  status: "working",
  focused: false,
  program: { name: "Claude" },
  ...more,
});

/**
 * @param {string} id
 * @param {string} name
 * @param {SpaceFacts["tabs"]} [tabs]
 * @returns {SpaceFacts}
 */
export const space = (id, name, tabs = []) => ({ id, name, tabs });

/** @param {Partial<{ agents: AgentFacts[], spaces: SpaceFacts[], terminals: unknown[], props: Record<string, unknown> }>} [facts] */
export function createFakeHost({ agents = [], spaces = [], terminals = [], props = {} } = {}) {
  const world = {
    now: 1000,
    visible: true,
    agents,
    spaces,
    terminals,
    panes: [{ pane: "pane-shell", focused: true }],
    /** @type {Map<string, unknown>} */
    shared: new Map(),
    /** @type {Block[]} */
    blocks: [{ id: "sidebar" }, { id: "main" }, { id: "clearing", hidden: true }],
    /** @type {[string, Record<string, unknown> | undefined][]} */
    ran: [],
    out: "", // what a program that is started prints
    /** @type {[string, string[]][]} */
    started: [],
    /** @type {string | null} */
    failure: null,
    /** @type {{ title: string, body: string, level: string }[]} */
    notes: [],
  };
  /** @type {string[]} */
  const warnings = [];
  /** @type {((command: string) => void)[]} */
  const waiting = [];
  /** @type {Host} */
  const host = {
    agents: () => world.agents,
    spaces: () => world.spaces,
    terminals: () => world.terminals,
    panes: () => world.panes,
    layout: () => ({ id: "root", children: [{ id: "work", children: world.blocks }] }),
    run: (name, args) => {
      world.ran.push([name, args]);
      const block = world.blocks.find((one) => one.id === args?.id);
      if (block !== undefined && name === "layout.show") block.hidden = false;
      if (block !== undefined && name === "layout.hide") block.hidden = true;
    },
    shared: (key) => world.shared.get(key),
    setShared: (key, value) => {
      world.shared.set(key, value);
    },
    look: () => ({ dark: true, zoom: 1.2 }),
    theme: () => ({ accent: "#ffffff", dim: "#888888", hover: "#222222", foreground: "#eeeeee" }),
    props: () => props,
    visible: () => world.visible,
    now: () => world.now,
    nextCommand: () => new Promise((resolve) => waiting.push(resolve)),
    checking: () => false,
    platform: "windows",
    notify: (note) => {
      world.notes.push(note);
    },
    exec: async (command, args) => {
      world.started.push([command, args]);
      return { out: world.out, failure: world.failure };
    },
    warn: (message) => {
      warnings.push(message);
    },
  };
  return {
    host: { ...host, recall: () => null, keep: () => {} },
    world,
    warnings,
    /** Which of the blocks can be seen. */
    showing: () => world.blocks.filter((block) => block.hidden !== true).map((block) => block.id),
    /** Gives a command to every copy that waits for one, as Herdr may. @param {string} command */
    command: (command) => {
      for (const resolve of waiting.splice(0)) resolve(command);
    },
  };
}
