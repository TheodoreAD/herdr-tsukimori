// The views of tsukimori-clearing under Node: see ../../support/view-world.js. This file says what is its own.
import { createCx, viewLoader } from "../../support/view-world.js";

export { byId, called, fire, idsOf, textOf } from "../../support/view-world.js";
/** @typedef {import("../../support/view-world.js").Node} Node */
/** @typedef {import("../../support/view-world.js").Cx} Cx */
/** @typedef {{ init: (props: unknown, cx: unknown) => void, update: (props: unknown) => void, render: () => { node: Node } }} Inner */

/** Loads the mod's main.js. Call it after the fake world exists: the stand-in for `herdr` answers from it. */
export const loadMod = viewLoader({
  name: "tsukimori-clearing",
  global: "__clearing",
  stubs: new URL("./stubs/", import.meta.url),
  also: [{ from: new URL("../../../../config/herdr-app/shared/creature.js", import.meta.url), to: "views/creature.js" }],
});

/** A context that can also make views inside a view, and keeps every timer that was set once. */
export function createClearingCx() {
  const world = createCx();
  /** @type {{ ms: number, body: (cx: unknown) => void }[]} */
  const later = [];
  /** @type {Inner[]} */
  const inner = [];
  const keyboard = { taken: 0 };
  const cx = {
    ...world.cx,
    focus_handle: () => ({
      focus: () => {
        keyboard.taken += 1;
      },
    }),
    spawn: (/** @type {(cx: unknown) => unknown} */ body) => {
      world.tasks.push(Promise.resolve(body(cx)));
    },
    timer: {
      every: world.cx.timer.every,
      after: (/** @type {number} */ ms, /** @type {(cx: unknown) => void} */ body) => {
        later.push({ ms, body });
      },
    },
    new: (/** @type {new () => Inner} */ Class, /** @type {unknown} */ props) => {
      const view = new Class();
      view.init(props, cx);
      inner.push(view);
      return {
        set_props: (/** @type {unknown} */ next) => view.update(next),
        get node() {
          return view.render().node;
        },
      };
    },
  };
  return {
    ...world,
    cx: /** @type {Cx} */ (/** @type {unknown} */ (cx)),
    later,
    /** How often the scene has taken the keyboard. */
    keyboard,
    /** Lets every timer that was set once run out, and says after how long. */
    pass: () => later.splice(0).map(({ ms, body }) => (body(cx), ms)),
    /** A second of the scene's own clock. */
    second: () => {
      for (const { body } of world.timers) body(/** @type {never} */ (cx));
    },
  };
}
