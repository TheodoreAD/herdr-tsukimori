// The clearing with a place for each project: the light over it, a wooden sign with its name, and its sessions, each with
// its name beside it. core/places.js says who sits where; this draws them.

import { div, image } from "gpui-kit";
import { NOT_KNOWN } from "../core/meadow.js";
import { heapOf, lines, swarm, troop } from "../core/places.js";
import { ago } from "../core/queue.js";
import { PLACES } from "../core/spots.js";
import { SIZE } from "../shared/type-scale.js";
import { closesIt, told } from "./clearing.js";
import { spirit } from "./creature.js";

/** @import { Board, PlaceName, Seat } from "../core/places.js" */
/** @import { Session } from "../core/meadow.js" */
/** @import { Brush, Element } from "./draw.js" */
/** @import { Look } from "./look.js" */

const LINE = 14; // Herdr's px: a line of a name
const WOOD = /** @type {const} */ ({
  post: "#4a3226",
  board: "#6f4c36",
  lit: "#c39a6c",
  shade: "#2a1c18",
  text: "#fbeccb",
});

/**
 * @typedef {object} Gathering
 * @property {readonly Board[]} boards
 * @property {readonly Seat[]} seats
 * @property {Brush} paint
 * @property {Look} look
 * @property {boolean} dark
 * @property {ReadonlySet<string>} needing the sessions with something that waits and was not put off
 * @property {string | null} chosen the session whose question is on the sheet
 * @property {(session: Session, clicks: number) => void} open
 * @property {(space: string) => void} go
 * @property {number} now
 * @property {string | null} toured the session that "to close" showed last
 * @property {(session: Session, clicks: number) => void} close
 */

const SWARM = swarm();
const GLIDE = [3, 2, 1, -1]; // a light flares up, fades and is gone, and the spot after it is next
const STEP = 7; // pixels from one subagent to the next
const HEAP = /** @type {const} */ ([26, 10]); // pixels: a picture of leaves

/** @param {Gathering} scene @param {PlaceName} name @returns {Element} */
function light({ paint, dark }, name) {
  const { middle, light: half } = PLACES[name];
  return image(`mods/tsukimori-clearing/pictures/light-${name}.png`)
    .absolute()
    .left(paint.px(middle[0] - half[0]))
    .top(paint.px(middle[1] - half[1]))
    .w(paint.px(2 * half[0] + 1))
    .h(paint.px(2 * half[1] + 1))
    .opacity(dark ? 1 : 0.6);
}

/** @param {Gathering} scene @param {Board} board @returns {Element} */
function sign({ paint, go }, { id, name, x, y, more }) {
  const { px } = paint;
  const post = div().absolute().left(px(29)).bottom(0).w(px(2)).h(px(8)).bg(WOOD.post);
  const board = div()
    .px(px(2))
    .h(px(8))
    .flex()
    .items_center()
    .bg(WOOD.board)
    .border_t(px(1))
    .border_color(WOOD.lit)
    .text_size(SIZE.body)
    .font_weight(700)
    .text_color(WOOD.text)
    .whitespace_nowrap()
    .child(more.length > 0 ? `${name}  +${more.length}` : name);
  return paint
    .box(`sign-${id}`, x, y, 60, 15)
    .flex()
    .justify_center()
    .items_start()
    .cursor_pointer()
    .tooltip(
      [`Go to ${name}`, ...(more.length > 0 ? ["No seat for these here:", ...more.map((one) => one.name)] : [])].join(
        "\n",
      ),
    )
    .on_click(() => go(id))
    .child(post)
    .child(board);
}

/** @param {Gathering} scene @param {Seat} seat @returns {Element} the leaves that gather on who has finished */
function leaves({ paint, now }, { session, x, y }) {
  const heap = heapOf(now - (session.since ?? now));
  const [wide, high] = HEAP;
  const turn = session.address.length > 0 ? (session.address.codePointAt(session.address.length - 1) ?? 0) % 2 : 0;
  return image(`mods/tsukimori-clearing/pictures/leaves-${heap}-${turn}.png`)
    .absolute()
    .left(paint.px(x - wide / 2))
    .top(paint.px(y + 2 - high))
    .w(paint.px(wide))
    .h(paint.px(high));
}

/**
 * Under the name of who has finished: how long ago, and that a press closes it or why it had better stay.
 * @param {Gathering} scene
 * @param {Seat} seat
 * @returns {Element}
 */
function tag({ paint, look, now, toured, close }, { session, x, y }) {
  const { address, since, keeps, driver } = session;
  const safe = keeps?.length === 0;
  const [reason] = keeps ?? [];
  const may = safe ? (toured === address ? "close  X" : "close") : reason === NOT_KNOWN ? "not known if saved" : reason;
  const says = driver === null ? may : closesIt(driver);
  const parts = [...(since === null ? [] : [ago(now - since)]), ...(says === undefined ? [] : [says])];
  const label = div()
    .id(`close-${address}`)
    .absolute()
    .left(paint.px(x + 8))
    .top(paint.px(y + 0.5))
    .px(4)
    .rounded(5)
    .bg(`${look.paper}${safe ? "d9" : "80"}`)
    .text_size(SIZE.small)
    .line_height(`${LINE}px`)
    .text_color(safe ? look.close : look.dim)
    .whitespace_nowrap()
    .child(parts.join(" · "));
  return safe
    ? label
        .cursor_pointer()
        .hover((s) => s.bg(look.close).text_color(look.paper))
        .tooltip("Close this session. Its work is committed and pushed, and the conversation can be resumed")
        .on_click((event) => close(session, event.click_count))
    : label.tooltip(told(session).join("\n"));
}

/**
 * A session's subagents: creatures of what they run on, half as large, in a row at its feet.
 * @param {Gathering} scene
 * @param {Seat} seat
 * @param {number} foot
 * @returns {Element[]}
 */
function helpers({ paint, look }, { session, x }, foot) {
  const { drawn, rest } = troop(session);
  const row = drawn.flatMap((helper, i) => {
    const id = `helper-${session.address}-${helper.id}`;
    const shows = spirit(helper.id, "working", helper.runs);
    return shows === null
      ? []
      : [
          paint
            .small(id, x - 3 + i * STEP, foot, shows.letters, shows.ms, 0.5)
            .tooltip(`${helper.name}, a subagent of ${session.name}`),
        ];
  });
  if (rest === 0) return row;
  const more = div()
    .id(`more-${session.address}`)
    .absolute()
    .left(paint.px(x - 7 + drawn.length * STEP))
    .top(paint.px(foot - 5))
    .px(3)
    .rounded(4)
    .bg(`${look.paper}ad`)
    .text_size(SIZE.small)
    .line_height(`${LINE}px`)
    .text_color(look.text)
    .child(`+${rest}`);
  return [...row, more];
}

/** @param {Gathering} scene @param {Seat} seat @returns {Element[]} */
function member(scene, { session, x, y }) {
  const { paint, look, needing, chosen, open } = scene;
  const { px } = paint;
  const { address, status } = session;
  const alarm = needing.has(address);
  const finished = !alarm && (status === "done" || status === "idle");
  const shows = spirit(address, status);
  const spot = paint
    .box(`spot-${address}`, x, y + 4, 28, 8)
    .rounded(px(4))
    .bg(chosen === address ? look.alarm : look.spot)
    .opacity(chosen === address ? 0.6 : 0.4);
  const plate = div()
    .id(`name-${address}`)
    .absolute()
    .left(px(x + 8))
    .top(px(y - 13))
    .px(4)
    .py(1)
    .rounded(5)
    .bg(alarm ? look.alarm : `${look.paper}${status === "idle" ? "80" : "ad"}`)
    .text_size(SIZE.small)
    .line_height(`${LINE}px`)
    .text_color(alarm ? look.paper : look.text)
    .whitespace_nowrap()
    .children(lines(session.name).map((line) => div().child(line)));
  return [
    ...(session.focused || chosen === address ? [spot] : []),
    ...(shows === null ? [] : [paint.small(`spirit-${address}`, x, y, shows.letters, shows.ms)]),
    // Leaves are for what the person may close.
    ...(finished && session.driver === null ? [leaves(scene, { session, x, y })] : []),
    plate,
    // What takes the click lies over the creature and its name; the lights over it have tooltips of their own.
    paint
      .box(`touch-${address}`, x + 14, y + 3, 44, 18)
      .cursor_pointer()
      .tooltip(told(session).join("\n"))
      .on_click((event) => open(session, event.click_count)),
    // Over what takes the click, since a press here closes it.
    ...(finished ? [tag(scene, { session, x, y })] : []),
    ...helpers(scene, { session, x, y }, y + (finished ? 13 : 9)), // below the line that says it has finished
  ];
}

/** @param {Gathering} scene @returns {Element[]} the lights, and then everything from the furthest to the nearest */
export function gathering(scene) {
  const { boards, seats, paint } = scene;
  const burning = boards.some((board) => board.place === "fire");
  const [x, y] = PLACES.fire.middle;
  // Light that goes from spot to spot on the beat of all the rest. Lights that slide redraw the window all the time.
  const circling = boards.some((board) => board.place === "fireflies")
    ? SWARM.map((spot, i) =>
        paint.sprite(`swarm-${i}`, "firefly", spot.x, spot.y, {
          ms: 450,
          order: GLIDE.map((_, n) => GLIDE[(n + spot.turn) % GLIDE.length] ?? -1),
        }),
      )
    : [];
  return [
    ...boards.map((board) => light(scene, board.place)),
    ...[
      ...(burning ? [{ y: y + 14, els: [paint.sprite("campfire", "fire", x, y + 14, { ms: 300 })] }] : []),
      ...boards.map((board) => ({ y: board.y, els: [sign(scene, board)] })),
      ...seats.map((seat) => ({ y: seat.y, els: member(scene, seat) })),
    ]
      .toSorted((a, b) => a.y - b.y)
      .flatMap(({ els }) => els),
    ...circling,
  ];
}
