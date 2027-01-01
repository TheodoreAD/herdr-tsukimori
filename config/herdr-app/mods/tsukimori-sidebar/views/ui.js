// The look, as tokens and a few small components: Herdr's own conventions, with only what this mod uses.
// Components return ordinary elements, so a caller can chain on them. The sizes are plain px: Herdr
// scales a mod's sizes by the zoom itself.

import { h_flex } from "gpui-base";
import { div, image, svg } from "gpui-kit";
import { SIZE } from "../shared/type-scale.js";
import { creature } from "./creature.js";

/** @import { Element } from "gpui-kit" */
/** @import { TabIcon } from "../core/lists.js" */
/** @import { Theme } from "../flows/host-type.js" */

export const TEXT = { body: SIZE.body, label: SIZE.small, caption: SIZE.small };
/** The height of every row of a list, so the tree lines of a column of rows meet. */
export const ROW_HEIGHT = 26;
/** The width of one column of tree line. */
export const RAIL_WIDTH = 14;
/** The widest a name may be before it is cut short, in px. */
export const NAME_WIDTH = 190;

/**
 * @param {string} name a file under this mod's icons/, without `.svg`
 * @param {number} [size]
 * @returns {Element}
 */
export function icon(name, size = 14) {
  return svg(`mods/tsukimori-sidebar/icons/${name}.svg`).size(size).flex_none();
}

/**
 * A program's picture: a one-colour glyph in the text's colour, or an image in its own.
 * @param {TabIcon | null} picture none leaves its room empty, so rows still line up
 * @param {number} size
 * @param {`#${string}`} colour
 * @returns {Element}
 */
export function programPicture(picture, size, colour) {
  if (picture === null) return div().size(size).flex_none();
  return picture.tint
    ? svg(picture.icon).size(size).flex_none().text_color(colour)
    : image(picture.icon).size(size).flex_none();
}

/**
 * @typedef {object} IconButtonInput
 * @property {string} id
 * @property {string} icon an icon's name
 * @property {string} label its tooltip and accessibility label
 * @property {Theme} theme
 * @property {(cx: import("gpui-kit").Context) => void} onClick
 * @property {boolean} [muted] drawn dimmer, for a state that is off
 * @property {number} [size] the icon's size
 */

/**
 * A square icon that does something on a click. A press on it starts no drag of the row it sits on.
 * @param {IconButtonInput} input
 * @returns {Element}
 */
export function iconButton({ id, icon: name, label, theme, onClick, muted = false, size = 14 }) {
  return div()
    .id(id)
    .size(ROW_HEIGHT - 4)
    .flex_none()
    .flex()
    .items_center()
    .justify_center()
    .rounded(6)
    .cursor_pointer()
    .text_color(muted ? theme.dim : theme.muted)
    .tooltip(label)
    .accessibility_label(label)
    .hover((s) => s.bg(theme.hover).text_color(theme.foreground))
    .on_mouse_down("left", (_event, cx) => cx.stop_propagation())
    .on_click((_event, cx) => {
      cx.stop_propagation();
      onClick(cx);
    })
    .child(icon(name, size));
}

/** A popup menu's padding and the gap between its lines. */
export const MENU_PADDING = 5;
export const MENU_GAP = 2;
/** A popup menu's line between two parts, with its margins. */
export const RULE_HEIGHT = 9;

/**
 * @param {string} id
 * @param {string} label
 * @param {Element} mark what stands before the label: a tick, an arrow or an empty square of its size
 * @param {Theme} theme
 * @param {() => void} choose
 * @returns {Element} one choice of a popup menu
 */
export function menuRow(id, label, mark, theme, choose) {
  return h_flex()
    .id(id)
    .h(ROW_HEIGHT)
    .flex_none()
    .px(8)
    .gap(6)
    .items_center()
    .rounded(6)
    .cursor_pointer()
    .hover((s) => s.bg(theme.hover))
    .on_click(choose)
    .child(mark)
    .child(div().flex_1().min_w(0).truncate().child(label));
}

/**
 * @param {Theme} theme
 * @returns {Element} the line between two parts of a popup menu
 */
export function menuRule(theme) {
  return div().flex_none().h(1).my(4).bg(theme.border);
}

/**
 * @param {number} count
 * @param {Theme} theme
 * @returns {Element} the small count a heading carries
 */
export function badge(count, theme) {
  return div()
    .px(5)
    .h(15)
    .rounded(8)
    .flex()
    .items_center()
    .bg(theme.hover)
    .text_size(TEXT.caption)
    .text_color(theme.muted)
    .child(String(count));
}

/**
 * One column of a tree: a vertical line, with a branch to the right where the row hangs from it.
 * @param {"├" | "└" | "│" | ""} kind
 * @param {Theme} theme
 * @returns {Element}
 */
export function rail(kind, theme) {
  const middle = RAIL_WIDTH / 2;
  return div()
    .relative()
    .w(RAIL_WIDTH)
    .h(ROW_HEIGHT)
    .flex_none()
    .when(kind !== "", (el) =>
      el.child(
        div()
          .absolute()
          .left(middle)
          .top(0)
          .w(1)
          .h(kind === "└" ? ROW_HEIGHT / 2 : ROW_HEIGHT)
          .bg(theme.border),
      ),
    )
    .when(kind === "├" || kind === "└", (el) =>
      el.child(
        div()
          .absolute()
          .left(middle)
          .top(ROW_HEIGHT / 2)
          .w(middle - 1)
          .h(1)
          .bg(theme.border),
      ),
    );
}

/**
 * @param {readonly ("├" | "└" | "│" | "")[]} lines
 * @param {Element} row
 * @param {Theme} theme
 * @returns {Element} the row with its tree lines in front
 */
export function nested(lines, row, theme) {
  return h_flex()
    .children(lines.map((kind) => rail(kind, theme)))
    .child(row.flex_1().min_w(0));
}

/**
 * The spirit of an agent in a state: its colour and its pose say what the state is. A state with no
 * spirit leaves an empty mark, so rows still line up.
 * @param {string} who the agent's address, which keeps its spirit the same everywhere
 * @param {string | null} status
 * @param {{ model: string | null, effort: string | null }} [runs] what a subagent runs on
 * @returns {Element}
 */
export function statusMark(who, status, runs) {
  return (status === null ? null : creature(who, status, runs)) ?? div().size(7).mx(3).flex_none();
}

/**
 * @param {string} text
 * @param {Theme} theme
 * @returns {Element} a heading above a group of rows
 */
export function groupLabel(text, theme) {
  return div().text_size(TEXT.caption).font_medium().text_color(theme.dim).child(text);
}

/**
 * The line across the list that shows where a dragged space would land. It takes no height: it lies over the
 * gap before or after the element it is in, which is `relative`.
 * @param {Theme} theme
 * @param {"before" | "after"} edge
 * @returns {Element}
 */
export function dropLine(theme, edge) {
  return div()
    .id(`drop-line-${edge}`)
    .absolute()
    .left(0)
    .right(0)
    .h(2)
    .rounded(1)
    .bg(theme.accent)
    .when(edge === "before", (el) => el.top(-1))
    .when(edge === "after", (el) => el.bottom(-1));
}

/**
 * A name on the faint wash of its space's colour, cut short when it is long.
 * @param {string} name
 * @param {`#${string}` | null} wash
 * @param {`#${string}`} colour
 * @returns {Element}
 */
export function nameChip(name, wash, colour) {
  return div()
    .px(7)
    .py(1)
    .rounded(5)
    .max_w(NAME_WIDTH)
    .min_w(0)
    .truncate()
    .text_color(colour)
    .when(wash !== null, (el) => (wash === null ? el : el.bg(wash)))
    .child(name);
}
