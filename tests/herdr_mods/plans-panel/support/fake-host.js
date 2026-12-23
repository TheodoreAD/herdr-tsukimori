// A Host (flows/host-type.js) for the plans panel's tests: files in memory, and a `run` that answers only
// what the test scripted, so a flow that asks for something it should not fails loudly. It is typed as
// `Host`, so a change to the contract fails the type check.

import { HostError } from "../../../../config/herdr-app/mods/plans-panel/shared/errors.js";

/** @import { Host } from "../../../../config/herdr-app/mods/plans-panel/flows/host-type.js" */

/** @typedef {{ code: number, stdout: string, stderr: string }} Done */

export const HOME = "/home/tester";
export const PLANS_PY = `${HOME}/.agents/skills/plan-conveyor/scripts/plans.py`;

/**
 * @param {object} [options]
 * @param {Record<string, string>} [options.files] absolute path to text
 * @param {number} [options.now] epoch milliseconds
 * @param {number} [options.offsetMinutes]
 * @param {string} [options.platform]
 * @param {(command: string, args: string[]) => Done | undefined} [options.run] answers a program, or returns
 *   nothing to say it cannot start
 * @returns {{ host: Host, runs: string[][], clock: { now: number } }}
 */
export function createFakeHost(options = {}) {
  const files = new Map(Object.entries(options.files ?? {}));
  /** @type {string[][]} */
  const runs = [];
  const clock = { now: options.now ?? 1_766_138_400_000 };
  /** @type {Host} */
  const host = {
    platform: options.platform ?? "linux",
    home: HOME,
    now: () => clock.now,
    utcOffsetMinutes: () => options.offsetMinutes ?? 0,
    run: async (command, args) => {
      runs.push([command, ...args]);
      const answered = options.run?.(command, args);
      if (answered === undefined) throw new HostError(`${command}: cannot start in this test`);
      return answered;
    },
    readText: async (path) => files.get(path) ?? null,
    exists: async (path) => files.has(path),
  };
  return { host, runs, clock };
}

/**
 * @param {string} stdout
 * @param {number} [code]
 * @param {string} [stderr]
 * @returns {Done}
 */
export function answer(stdout, code = 0, stderr = "") {
  return { code, stdout, stderr };
}
