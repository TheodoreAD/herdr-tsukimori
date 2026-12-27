// A stand-in for Herdr's `herdr` module, written into a copy of the mod's node_modules. Every function
// answers from the fake world a test put in `globalThis.__clearing` (support/fake-host.js), so host.js, the
// one file that imports this, is run for real.

/** @returns {ReturnType<typeof import("../../fake-host.js").createFakeHost>} */
const fake = () => /** @type {never} */ (/** @type {Record<string, unknown>} */ (globalThis).__clearing);

export const agents = () => fake().host.agents();
export const checking = () => fake().host.checking();
export const exec = async (/** @type {string} */ command, /** @type {string[]} */ args) => {
  const { out, failure } = await fake().host.exec(command, args);
  return { code: failure === null ? 0 : 1, stdout: `${out}\n`, stderr: failure ?? "" };
};
export const notify = (/** @type {{ title: string, body: string, level: "info" | "warning" | "error" }} */ note) => fake().host.notify(note);
export const layout = () => fake().host.layout();
export const nextCommand = () => fake().host.nextCommand();
export const panes = () => fake().host.panes();
export const props = () => fake().host.props();
export const run = (/** @type {string} */ name, /** @type {Record<string, unknown>} */ args) => fake().host.run(name, args);
export const setShared = (/** @type {string} */ key, /** @type {unknown} */ value) => fake().host.setShared(key, value);
export const settings = () => fake().host.look();
export const shared = (/** @type {string} */ key) => fake().host.shared(key);
export const spaces = () => fake().host.spaces();
export const terminals = () => fake().host.terminals();
export const theme = () => fake().host.theme();
export const window = () => ({ visible: fake().host.visible() });
