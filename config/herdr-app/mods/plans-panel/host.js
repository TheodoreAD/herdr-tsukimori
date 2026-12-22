// What the flows ask of the machine, made of Herdr's own modules (flows/host-type.js says what). Everything
// else that reads is handed a Host, so it runs under Node in a test on a fake. Nothing here runs at load:
// `createHost` is called by the mod when it starts.

// Herdr's engine names its built-in modules without the `node:` prefix (types/gpui-kit.d.ts declares them so).
// biome-ignore lint/style/useNodejsImportProtocol: see above
import { exists } from "fs/promises";
import { exec, home, readTextFile } from "herdr";
// biome-ignore lint/style/useNodejsImportProtocol: see above
import process from "process";
import { HostError } from "./shared/errors.js";

/** @import { Host } from "./flows/host-type.js" */

/** How long a program may take when its caller does not say, in ms. */
const COMMAND_TIMEOUT_MS = 30_000;

/** @returns {Host} */
export function createHost() {
  return {
    platform: process.platform,
    home: home().replaceAll("\\", "/"),
    now: () => Date.now(),
    utcOffsetMinutes: (instant) => -new Date(instant).getTimezoneOffset(),
    run: async (command, args, options = {}) => {
      try {
        return await exec(command, args, { timeout: options.timeout ?? COMMAND_TIMEOUT_MS });
      } catch (error) {
        throw new HostError(`${command}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
      }
    },
    // A plan that cannot be read (Herdr reads text up to 1 MiB) is listed without its questions.
    readText: (path) => readTextFile(path).catch(/** @returns {null} */ () => null),
    exists: (path) => exists(path),
  };
}
