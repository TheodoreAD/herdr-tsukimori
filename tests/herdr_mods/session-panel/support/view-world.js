// The session panel's views under Node: see ../../support/view-world.js. This file says what is its own.
import { viewLoader } from "../../support/view-world.js";
export { byId, called, createCx, fire, textOf } from "../../support/view-world.js";

/** Loads the mod's main.js. Call it after the fake world exists: the stand-in for `herdr` answers from it. */
export const loadMod = viewLoader({
  name: "session-panel",
  global: "__panel",
  stubs: new URL("./stubs/", import.meta.url),
  // host.js imports Herdr's own `fs/promises`, which Node's does not match: a test hands the mod its machine.
  also: [{ from: new URL("./stubs/host.js", import.meta.url), to: "host.js" }],
});
