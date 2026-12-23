// A stand-in for Herdr's `herdr` module: it answers from the world a test put in `globalThis.__panel`.

const fake = () => /** @type {any} */ (globalThis).__panel;

export const agents = () => fake().world.agents;
export const focused = () => fake().world.focused;
export const terminals = () => fake().world.terminals;
export const panes = () => fake().world.panes;
export const spaces = () => fake().world.spaces;
export const keys = () => [{ section: "global", action: "app.palette", keys: "secondary-shift-p" }];
export const window = () => ({ platform: "linux", visible: fake().world.visible });
export const layout = () => fake().world.layout;
export const props = () => fake().world.props;
export const checking = () => false;
export const settings = () => ({ zoom: 1, dark: true });
export const fonts = () => [];
export const theme = () => new Proxy({}, { get: (_, name) => `#${String(name)}` });
export const setShared = (/** @type {string} */ key, /** @type {unknown} */ value) => void fake().world.shared.set(key, value);
export const shared = (/** @type {string} */ key) => fake().world.shared.get(key) ?? null;
export const run = (/** @type {string} */ name, /** @type {unknown} */ args) => {
  fake().ran.push(args === undefined ? [name] : [name, args]);
};
export const openOverlay = () => "1";
export const closeOverlay = () => null;
export const nextCommand = () => new Promise(() => {});
