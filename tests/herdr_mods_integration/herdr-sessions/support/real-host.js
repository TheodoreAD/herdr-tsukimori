// A Host (flows/host-type.js) of herdr-sessions over the machine itself, for the integration tests: real
// files under a folder the test made, the real `hc` of herdr-core, and the real system shell for the
// byte-range reads. Nothing is faked except what only the app's engine provides (`exec`, `hc`, the
// compare-and-swap `writeTextFile`, `appDo`, `hcSend`): the mod's own `createOsAccess` and
// `createOsActions` run as shipped.

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { createOsActions } from "../../../../config/herdr-app/mods/herdr-sessions/flows/os-actions.js";
import { HostError } from "../../../../config/herdr-app/mods/herdr-sessions/shared/errors.js";
import { createOsAccess } from "../../../../config/herdr-app/mods/herdr-sessions/shared/os-access.js";
import { execute } from "../../support/process.js";

/** @import { Host } from "../../../../config/herdr-app/mods/herdr-sessions/flows/host-type.js" */

/**
 * @param {string} root a folder the test owns: it is the home folder
 * @param {{ platform?: string }} [options]
 * @returns {{ host: Host, runs: string[][] }} the host, and every program it started
 */
export function createRealHost(root, options = {}) {
  const platform = options.platform ?? process.platform;
  /** @type {string[][]} */
  const runs = [];

  /** @type {Host["run"]} */
  const run = async (command, args, runOptions) => {
    runs.push([command, ...args]);
    const result = await execute(command, args, runOptions);
    if (result.code === -1) throw new HostError(`${command}: ${result.stderr}`);
    return result;
  };
  /** The app's `hc`: herdr-core's command line, answering with what the program printed. */
  const hc = (/** @type {string[]} */ args) => {
    runs.push(["hc", ...args]);
    return execute("hc", args);
  };
  const exists = async (/** @type {string} */ path) => existsSync(path);
  const unscripted = (/** @type {string} */ name) => async () => {
    throw new Error(`the integration host does not do ${name}`);
  };

  return {
    runs,
    host: {
      platform,
      home: root,
      now: () => Date.now(),
      utcOffsetMinutes: (instant) => -new Date(instant).getTimezoneOffset(),
      sleep: async () => {},
      run,
      appDo: unscripted("appDo"),
      hcSend: unscripted("hcSend"),
      readText: async (path) => (existsSync(path) ? readFileSync(path, "utf8") : null),
      writeText: async (path, text, expected) => {
        const current = existsSync(path) ? readFileSync(path, "utf8") : null;
        if (current !== expected) throw new HostError(`stale write to ${path}`);
        mkdirSync(dirname(path), { recursive: true }); // as Herdr's own does
        writeFileSync(path, text);
      },
      listDir: async (path) => (existsSync(path) ? readdirSync(path) : []),
      exists,
      ...createOsAccess(run, platform, hc),
      ...createOsActions(run, platform),
      hcCall: unscripted("hcCall"),
    },
  };
}

/** @param {string} path @returns {number} the size of a file */
export const sizeOf = (path) => statSync(path).size;