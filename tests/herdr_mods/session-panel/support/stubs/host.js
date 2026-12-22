// What stands in for the mod's host.js: the machine a test put in `globalThis.__panel` (../fake-host.js).
export const createHost = () => /** @type {any} */ (globalThis).__panel.machine.host;
