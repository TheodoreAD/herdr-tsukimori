// The questions of a session, as the lists draw them: the pill on the session's row, the bulleted row of
// each question, and the count a fold shows. What a question says and where it belongs is core/questions.js;
// which rows hang from which session is views/agents.js.

import { h_flex } from "gpui-base";
import { div } from "gpui-kit";
import { formatAge } from "../core/agents.js";
import { tooltipOf } from "../core/questions.js";
import { ROW_HEIGHT, TEXT } from "./ui.js";

/** @import { Context, Element } from "gpui-kit" */
/** @import { Question } from "../core/questions.js" */
/** @import { Theme } from "../flows/host-type.js" */

/** @param {number} count */
const many = (count) => `${count} question${count === 1 ? "" : "s"}`;

/**
 * @typedef {object} PillInput
 * @property {string} address
 * @property {number} count
 * @property {boolean} unfolded
 * @property {(cx: Context) => void} onClick
 * @property {Theme} theme
 */

/**
 * The count of a session's open questions, which shows or hides them. A click on it is not one on its row.
 * @param {PillInput} input
 * @returns {Element}
 */
export function questionPill({ address, count, unfolded, onClick, theme }) {
  return div()
    .id(`asks-${address}`)
    .flex_none()
    .px(6)
    .h(16)
    .rounded(8)
    .flex()
    .items_center()
    .cursor_pointer()
    .bg(theme.hover)
    .text_size(TEXT.caption)
    .text_color(theme.blocked ?? theme.muted)
    .tooltip(`${many(count)} for you: click to ${unfolded ? "hide" : "show"}`)
    .on_mouse_down("left", (_event, cx) => cx.stop_propagation())
    .on_click((_event, cx) => {
      cx.stop_propagation();
      onClick(cx);
    })
    .child(`? ${count}`);
}

/**
 * @typedef {object} RowInput
 * @property {Question} question
 * @property {number} now epoch ms
 * @property {(cx: Context) => void} onClick
 * @property {Theme} theme
 */

/**
 * @param {RowInput} input
 * @returns {Element} a bullet, the question's title and its age
 */
export function questionRow({ question, now, onClick, theme }) {
  const colour = question.blocks === null && !question.reply ? theme.dim : (theme.blocked ?? theme.muted);
  return h_flex()
    .id(`question-${question.id}`)
    .h(ROW_HEIGHT)
    .px(6)
    .gap(6)
    .items_center()
    .rounded(6)
    .cursor_pointer()
    .text_size(TEXT.label)
    .text_color(theme.muted)
    .hover((s) => s.bg(theme.hover))
    .tooltip(tooltipOf(question))
    .on_click((_event, cx) => onClick(cx))
    .child(div().flex_none().size(6).mx(4).rounded(3).bg(colour))
    .child(
      div()
        .flex_1()
        .min_w(0)
        .truncate()
        .child(question.title ?? question.text),
    )
    .child(
      div()
        .flex_none()
        .text_size(TEXT.caption)
        .text_color(theme.dim)
        .child(question.at === null ? "" : formatAge(now - question.at)),
    )
    .child(
      div()
        .size(ROW_HEIGHT - 4)
        .flex_none(),
    ); // the logo's column, so the ages line up down the list
}

/**
 * @param {string} id what is folded
 * @param {number} count the questions inside it
 * @param {Theme} theme
 * @returns {Element}
 */
export function insideCount(id, count, theme) {
  return div()
    .id(`inside-${id}`)
    .flex_none()
    .px(5)
    .h(15)
    .rounded(8)
    .flex()
    .items_center()
    .bg(theme.hover)
    .text_size(TEXT.caption)
    .text_color(theme.blocked ?? theme.muted)
    .tooltip(`${many(count)} inside`)
    .child(`? ${count}`);
}
