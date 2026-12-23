// The clearing: a stone lantern for each space, a spirit for each session, its subagents small before it.
// core/meadow.js says who stands where; this draws them.

import { div } from "gpui-kit";
import { arrange } from "../core/meadow.js";
import { spirit } from "./creature.js";

/** @import { Grove, Place, Session, Sign } from "../core/meadow.js" */
/** @import { Brush, Element } from "./draw.js" */
/** @import { Look } from "./look.js" */

const WORDS = { working: "at work", blocked: "needs you", done: "done", idle: "asleep" };
const LINE = 16; // px: a line of writing

/**
 * @typedef {object} Scene
 * @property {readonly Grove[]} groves
 * @property {{ left: number, right: number }} edges
 * @property {Brush} paint
 * @property {Look} look
 * @property {(session: Session, clicks: number) => void} open
 * @property {(space: string) => void} go
 */

/**
 * A name under something, on paper of its own, since flowers may grow behind it.
 * @param {Scene} scene
 * @param {string} id
 * @param {{ x: number, y: number, width: number, text: string, bold?: boolean, alarm?: boolean, faint?: boolean }} label
 */
function name({ paint, look }, id, { x, y, width, text, bold = false, alarm = false, faint = false }) {
  return paint
    .box(id, x, y, width, 10)
    .h(LINE)
    .flex()
    .justify_center()
    .child(
      div()
        .max_w_full()
        .px(5)
        .rounded(4)
        .bg(alarm ? look.alarm : look.paper)
        .opacity(faint ? 0.72 : 0.94)
        .text_size(bold ? 12 : 11)
        .font_weight(bold ? 700 : 400)
        .line_height(`${LINE}px`)
        .text_color(alarm ? look.paper : faint ? look.dim : look.text)
        .truncate()
        .child(text),
    );
}

/** @param {Scene} scene @param {Sign} sign @returns {Element[]} */
function lantern(scene, { id, name: space, x, y }) {
  return [
    scene.paint
      .sprite(`sign-${id}`, "stone-lantern", x, y, { ms: 450 })
      .cursor_pointer()
      .tooltip(`Go to ${space}`)
      .on_click(() => scene.go(id)),
    name(scene, `sign-name-${id}`, { x, y: y + 13, width: 58, text: space, bold: true }),
  ];
}

/** @param {Scene} scene @param {Place} place @returns {Element[]} its subagents, and how many more there are */
function helpers({ paint, look }, { session, x, y }) {
  const { address, more } = session;
  const middle = (session.helpers.length - 1) / 2;
  const drawn = session.helpers.flatMap((helper, i) => {
    const shows = spirit(helper.id, "working", helper.runs); // by its id alone, as the sidebar has it
    if (shows === null) return [];
    const at = x + (i - middle) * 15 - (more > 0 ? 5 : 0);
    return [
      paint
        .small(`helper-${address}-${helper.id}`, at, y + 28, shows.letters, shows.ms)
        .tooltip(`${helper.name}, a subagent of ${session.name}`),
    ];
  });
  if (more === 0) return drawn;
  const rest = div().text_size(11).line_height(`${LINE}px`).text_color(look.text).child(`+${more}`);
  return [
    ...drawn,
    paint
      .box(`more-${address}`, x + 25, y + 26, 16, 10)
      .h(LINE)
      .child(rest),
  ];
}

/** @param {Scene} scene @param {Place} place @param {number} cell @returns {Element[]} */
function figure(scene, place, cell) {
  const { paint, look, open } = scene;
  const { session, x, y, from } = place;
  const { address, status } = session;
  const shows = spirit(address, status);
  const steps = from === null ? 0 : Math.max(0, Math.floor((x - from - 26) / 6));
  const path = Array.from({ length: steps }, (_, i) =>
    paint.sprite(`path-${address}-${i}`, "step", (from ?? 0) + 16 + i * 6, y - 1 + (i % 2), {
      ms: 300,
      order: [0, 1, 2, 3].map((n) => (n + 3 * i) % 4),
    }),
  );
  const spot = paint
    .box(`spot-${address}`, x, y + 5, 42, 10)
    .rounded(paint.px(5))
    .bg(look.spot)
    .opacity(0.4);
  const told = [
    `${session.name}: ${WORDS[status]}`,
    `In ${session.home}${session.starter === null ? "" : `, started by ${session.starter}`}`,
    "Click to see it on the right, double-click to go there",
  ];
  return [
    ...path,
    ...(session.focused ? [spot] : []),
    ...(shows === null ? [] : [paint.spirit(`spirit-${address}`, x, y, shows.letters, shows.ms)]),
    ...(status === "blocked" ? [paint.sprite(`lamp-${address}`, "lantern-0", x + 1, y - 27, { ms: 450 })] : []),
    name(scene, `name-${address}`, {
      x,
      y: y + 13,
      width: cell - 2,
      text: session.name,
      alarm: status === "blocked",
      faint: status === "idle",
    }),
    // What takes the click lies over the spirit and its name; the subagents before it have tooltips of their own.
    paint
      .box(`touch-${address}`, x, y + 13, Math.min(cell - 2, 56), 43)
      .cursor_pointer()
      .tooltip(told.join("\n"))
      .on_click((event) => open(session, event.click_count)),
    ...helpers(scene, place),
  ];
}

/** @param {Scene} scene @returns {Element[]} the furthest first */
export function clearing(scene) {
  const { left, right } = scene.edges;
  const { signs, places, cell } = arrange(scene.groves, Math.max(20, left + 12), Math.min(780, right - 12));
  return [
    ...signs.map((sign) => ({ y: sign.y, els: lantern(scene, sign) })),
    ...places.map((place) => ({ y: place.y, els: figure(scene, place, cell) })),
  ]
    .toSorted((a, b) => a.y - b.y)
    .flatMap(({ els }) => els);
}
