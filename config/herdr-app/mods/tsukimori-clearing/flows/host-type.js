// What the clearing asks of Herdr, as one contract. The real one is built in host.js, the only file that
// imports Herdr's own module; the flows and the views are handed a Host, so everything but host.js runs
// under Node in a test on a fake. This file holds types and nothing else.

/** @import { AgentFacts, SpaceFacts } from "../core/meadow.js" */

/** @typedef {Record<string, `#${string}`>} Theme every colour of the theme, by name */

/**
 * @typedef {object} Host
 * @property {() => readonly AgentFacts[]} agents
 * @property {() => readonly SpaceFacts[]} spaces
 * @property {() => readonly unknown[]} terminals
 * @property {() => readonly { pane: string, focused: boolean }[]} panes
 * @property {() => unknown} layout the shown layout's tree
 * @property {(name: string, args?: Record<string, unknown>) => void} run an app command
 * @property {(key: string) => unknown} shared a value every mod can see
 * @property {(key: string, value: unknown) => void} setShared
 * @property {() => { dark: boolean, zoom: number }} look
 * @property {() => Theme} theme
 * @property {() => Record<string, unknown>} props what the layout gave this copy
 * @property {() => boolean} visible false while the window is minimized or hidden
 * @property {() => number} now epoch milliseconds
 * @property {() => Promise<string>} nextCommand waits for the next `tsukimori-clearing.<command>`
 * @property {() => boolean} checking true while `herdr-app check` loads the mod, which runs init for real
 * @property {string} platform "windows", "win32", "macos", "darwin" or "linux"
 * @property {(note: { title: string, body: string, level: "info" | "warning" | "error" }) => void} notify
 * @property {(command: string, args: string[]) => Promise<{ out: string, failure: string | null }>} exec what it
 *   printed, and what went wrong
 * @property {(message: string) => void} warn a line in the app's log, never shown to the person
 */

export {};
