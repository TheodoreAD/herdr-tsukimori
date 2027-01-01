// The clearing: a stone lantern for each space, a spirit for each session, its subagents as lights over it.
// core/meadow.js says who stands where; this draws them.

import { div } from "gpui-kit";
import { SIZE } from "../shared/type-scale.js";
import { spirit } from "./creature.js";

/** @import { arrange, Place, Session, Sign } from "../core/meadow.js" */
/** @import { Brush, Element } from "./draw.js" */
/** @import { Look } from "./look.js" */

const WORDS = { working: "at work", blocked: "needs you", done: "finished, not read yet", idle: "asleep" };
const LINE = 16; // px: a line of writing

/**
 * @typedef {object} Scene
 * @property {ReturnType<typeof arrange>} stand who stands where
 * @property {Brush} paint
 * @property {Look} look
 * @property {ReadonlySet<string>} needing the sessions with something that waits and was not put off
 * @property {string | null} chosen the session whose question is on the sheet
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
        .text_size(bold ? SIZE.body : SIZE.small)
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

/**
 * @param {Pick<Scene, "paint" | "look" | "needing">} scene
 * @param {Place} place
 * @returns {Element[]} a session's subagents, and how many more there are
 */
export function helpers({ paint, look, needing }, { session, x, y }) {
  const { address, more } = session;
  const middle = (session.helpers.length - 1) / 2;
  // Beside the red lantern, which hangs in the middle.
  const up = y - (needing.has(address) ? 31 : 17);
  const drawn = session.helpers.map((helper, i) =>
    paint
      .sprite(`helper-${address}-${helper.id}`, "firefly", Math.round(x + (i - middle) * 5), up - (i % 2), {
        ms: 450,
        order: [1, 2, 3, 2].map((_, n, all) => all[(n + i) % 4] ?? 2), // never quite out, or it is lost in the grass
      })
      .tooltip(`${helper.name}, a subagent of ${session.name}`),
  );
  if (more === 0) return drawn;
  const rest = div().text_size(SIZE.small).line_height(`${LINE}px`).text_color(look.text).child(`+${more}`);
  return [
    ...drawn,
    paint
      .box(`more-${address}`, x + 26, up + 3, 14, 8)
      .h(LINE)
      .child(rest),
  ];
}

/** @param {NonNullable<Session["driver"]>} driver who closes a session that another one started */
export const closesIt = ({ name: driver, here }) =>
  here ? `${driver ?? "its driver"} closes it` : "is being tidied up";

/** @param {Session} session @returns {string[]} what its tooltip says, line by line */
export function told({ name: session, status, keeps, home, starter, driver }) {
  const resting = status === "idle" || status === "done";
  const closing =
    keeps?.length === 0
      ? [
          `Safe to close: ${status === "done" ? "finished" : "read"}, nothing asked or running, all its work committed and pushed`,
        ]
      : (keeps ?? []).length > 0
        ? [`Not safe to close: ${keeps?.join(", ")}`]
        : [];
  return [
    `${session}: ${WORDS[status]}`,
    ...(resting && driver !== null ? [`${closesIt(driver)}. Nothing for you to do`] : closing),
    `In ${home}${starter === null ? "" : `, started by ${starter}`}`,
    "Click to see it on the right, double-click to go there",
  ];
}

/** @param {Scene} scene @param {Place} place @param {number} cell @returns {Element[]} */
function figure(scene, place, cell) {
  const { paint, look, open, needing, chosen } = scene;
  const { session, x, y, from } = place;
  const { address, status } = session;
  const needs = needing.has(address);
  const shows = spirit(address, status);
  const steps = from === null ? 0 : Math.max(0, Math.floor((x - from - 18) / 6));
  const path = Array.from({ length: steps }, (_, i) =>
    paint.sprite(`path-${address}-${i}`, "step", (from ?? 0) + 12 + i * 6, y - 1 + (i % 2), {
      ms: 300,
      order: [0, 1, 2, 3].map((n) => (n + 3 * i) % 4),
    }),
  );
  const spot = paint
    .box(`spot-${address}`, x, y + 4, 28, 8)
    .rounded(paint.px(4))
    .bg(chosen === address ? look.alarm : look.spot)
    .opacity(chosen === address ? 0.6 : 0.4);
  const safe = session.keeps?.length === 0;
  return [
    ...path,
    ...(session.focused || chosen === address ? [spot] : []),
    ...(shows === null ? [] : [paint.small(`spirit-${address}`, x, y, shows.letters, shows.ms)]),
    ...(needs ? [paint.sprite(`lamp-${address}`, "lantern-0", x + 1, y - 14, { ms: 450 })] : []),
    name(scene, `name-${address}`, {
      x,
      y: y + 13,
      width: cell - 2,
      text: safe ? `✓ ${session.name}` : session.name,
      alarm: needs,
      faint: status === "idle" && !safe,
    }),
    // What takes the click lies over the spirit and its name; the lights over it have tooltips of their own.
    paint
      .box(`touch-${address}`, x, y + 13, Math.min(cell - 2, 44), 28)
      .cursor_pointer()
      .tooltip(told(session).join("\n"))
      .on_click((event) => open(session, event.click_count)),
    ...helpers(scene, place),
  ];
}

/** @param {Scene} scene @returns {Element[]} the furthest first */
export function clearing(scene) {
  const { signs, places, cell } = scene.stand;
  return [
    ...signs.map((sign) => ({ y: sign.y, els: lantern(scene, sign) })),
    ...places.map((place) => ({ y: place.y, els: figure(scene, place, cell) })),
  ]
    .toSorted((a, b) => a.y - b.y)
    .flatMap(({ els }) => els);
}
