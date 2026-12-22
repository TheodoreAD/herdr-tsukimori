// What the flows ask of Herdr and the machine, as one contract. The real one is built in host.js; a test
// builds a fake of the same shape. This file holds types and nothing else.

/**
 * @typedef {(command: string, args: string[], options?: { timeout?: number }) => Promise<{ code: number, stdout: string, stderr: string }>} Run
 *   a program with the user's environment and a deadline; rejects with a HostError when it cannot start
 */

/**
 * @typedef {object} Host
 * @property {string} platform "windows", "win32", "macos", "darwin" or "linux"
 * @property {string} home the user's home directory, with `/` separators
 * @property {() => number} now epoch milliseconds
 * @property {(instant: number) => number} utcOffsetMinutes minutes east of UTC at that instant
 * @property {Run} run
 * @property {(path: string) => Promise<string | null>} readText a text file of at most 1 MiB; null when it is
 *   absent or cannot be read
 * @property {(path: string) => Promise<boolean>} exists
 */

export {};
