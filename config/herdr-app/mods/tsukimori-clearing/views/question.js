// One thing that waits, on a sheet of paper: who asks, what, and what can be done with it.

import { div } from "gpui-kit";
import { ago } from "../core/queue.js";
import { SIZE } from "../shared/type-scale.js";

/** @import { Entry } from "../core/queue.js" */
/** @import { Element } from "./draw.js" */
/** @import { Look } from "./look.js" */

const WIDTH = 460;
const DIALOG = "Later puts it off only until you open the clearing again.";
const LONGEST = 260; // characters of the question: the rest is where it was asked

/** @param {string} text */
const short = (text) => (text.length <= LONGEST ? text : `${text.slice(0, LONGEST).replace(/\s+\S*$/u, "")}…`);

/**
 * @typedef {object} Sheet
 * @property {Entry} entry
 * @property {string} place such as "2 of 3"
 * @property {number} now
 * @property {number} room the width of the scene, px
 * @property {Look} look
 * @property {readonly { id: string, label: string, act: () => void }[]} buttons
 */

/** @param {Sheet} sheet @returns {Element} */
export function questionPaper({ entry, place, now, room, look, buttons }) {
  const { session, title, text, blocks, at, dialog } = entry;
  const who = [session.home, session.name, ...(at === null ? [] : [ago(now - at)])].join(" · ");
  const line = () => div().w_full().min_w(0).flex_none();
  return div()
    .id("question")
    .w(Math.min(WIDTH, room - 24))
    .flex()
    .flex_col()
    .gap(4)
    .p(10)
    .rounded(8)
    .bg(look.sheet)
    .text_color(look.ink)
    .child(
      line()
        .flex()
        .gap(8)
        .text_size(SIZE.small)
        .text_color(look.pencil)
        .child(div().flex_1().min_w(0).truncate().child(who))
        .child(div().flex_none().child(place)),
    )
    .child(line().text_size(SIZE.title).font_weight(700).child(short(title)))
    .when(text !== null, (el) =>
      el.child(
        line()
          .text_size(SIZE.body)
          .child(short(text ?? "")),
      ),
    )
    .when(dialog, (el) => el.child(line().text_size(SIZE.small).text_color(look.pencil).child(DIALOG)))
    .when(blocks !== null && !dialog, (el) =>
      el.child(
        line()
          .text_size(SIZE.small)
          .text_color(look.pencil)
          .child(`Holds up: ${short(blocks ?? "")}`),
      ),
    )
    .child(
      line()
        .flex()
        .gap(6)
        .pt(4)
        .children(
          buttons.map(({ id, label, act }) =>
            div()
              .id(id)
              .px(10)
              .h(24)
              .flex()
              .items_center()
              .rounded(5)
              .border_1()
              .border_color(look.pencil)
              .cursor_pointer()
              .text_size(SIZE.body)
              .hover((s) => s.bg(look.press))
              .on_click((_event, cx) => {
                act();
                cx.notify();
              })
              .child(label),
          ),
        ),
    );
}
