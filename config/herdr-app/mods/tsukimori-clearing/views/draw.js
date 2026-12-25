// How a picture of the font becomes an element. Everything stands on the stage, a box as large as the
// painted landscape, and is placed by its feet in the landscape's own pixels.

import { div } from "gpui-kit";
import { EM, FAMILY, SPIRITS, SPRITES } from "../core/sprites.js";

/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {keyof typeof SPRITES} Sprite */
/** @typedef {ReturnType<typeof brush>} Brush */

/** The painted landscape's width and height, in its own pixels. */
export const WIDE = 800;
export const HIGH = 480;
const SPIRIT = 30; // pixels: a spirit's picture, square
const SMALL = 15; // the same from the sidebar's own font, as a session has it
const SMALL_FAMILY = "Tsukimori Spirits 10";
const SHADOW = /** @type {const} */ ({ dark: "#10312f", light: "#6f9f78" });

/**
 * One beat for everything that moves. Each change of a picture draws the whole window again, and changes that
 * fall together cost one drawing: with a speed of its own for each thing, the scene drew all the time.
 */
const BEAT = 150;

/**
 * How large a pixel of the landscape is, in the window's px before Herdr's zoom. Two is a whole number of
 * screen pixels at 100, 150 and 200%, so edges stay sharp; a scene too large for it takes more.
 * @param {number} width of the scene, in the window's px
 * @param {number} height
 */
export const fitPixel = (width, height) => Math.min(4, Math.max(2, Math.ceil(width / WIDE), Math.ceil(height / HIGH)));

/**
 * @param {number} pixel
 * @param {{ dark: boolean, zoom: number }} look
 */
export function brush(pixel, { dark, zoom }) {
  /** Pixels of the landscape in the px Herdr lays out in. @param {number} n */
  const px = (n) => (n * pixel) / zoom;

  /**
   * @param {string} id
   * @param {readonly number[]} letters
   * @param {number} ms how long each shows, brought to the beat; 0 for a still picture
   * @param {{ family?: string, em?: number }} [font]
   * @returns {Element} a line of text, as high as the font's letters
   */
  function text(id, letters, ms, { family = FAMILY, em = EM } = {}) {
    const size = px(em);
    const line = div()
      .id(id)
      .absolute()
      .left(0)
      .bottom(0)
      .font_family(family)
      .text_size(size)
      .line_height(`${size}px`)
      .whitespace_nowrap();
    const shown = letters.map((letter) => String.fromCharCode(letter));
    return ms > 0 && shown.length > 1
      ? line.frames(shown, BEAT * Math.max(1, Math.round(ms / BEAT)))
      : line.child(shown[0] ?? "");
  }

  /**
   * A box on the stage whose foot and middle are at (x, y).
   * @param {string} id
   * @param {number} x
   * @param {number} y
   * @param {number} width
   * @param {number} height
   */
  const box = (id, x, y, width, height) =>
    div()
      .id(id)
      .absolute()
      .left(px(Math.round(x - width / 2)))
      .top(px(y - height))
      .w(px(width))
      .h(px(height));

  return {
    px,
    box,
    /**
     * @param {string} id
     * @param {Sprite} name
     * @param {number} x
     * @param {number} y
     * @param {{ ms?: number, frame?: number, order?: readonly number[] }} [plays] `ms` a frame, or one still
     *   `frame`; `order` is the frames in turn, -1 for none
     */
    sprite(id, name, x, y, { ms = 0, frame = 0, order } = {}) {
      const [first, count, width, height] = SPRITES[name];
      const turns = order ?? (ms > 0 ? Array.from({ length: count }, (_, i) => i) : [frame]);
      const letters = turns.map((turn) => (turn < 0 ? 0x20 : first + turn));
      return box(id, x, y, width, height).child(text(`${id}-picture`, letters, ms));
    },
    /**
     * A spirit at full size, as the festival has them.
     * @param {string} id
     * @param {number} x
     * @param {number} y
     * @param {readonly number[]} letters counted from the first spirit's, as `spirit()` in creature.js gives them
     * @param {number} ms
     */
    spirit(id, x, y, letters, ms) {
      const mine = letters.map((letter) => SPIRITS + letter);
      return box(id, x, y + 2, SPIRIT, SPIRIT).child(text(`${id}-picture`, mine, ms));
    },
    /**
     * A small one, as large as in the sidebar, with a shadow of its own, since those letters have none.
     * @param {string} id
     * @param {number} x
     * @param {number} y
     * @param {readonly number[]} letters
     * @param {number} ms
     * @param {number} [scale] half for a subagent
     */
    small(id, x, y, letters, ms, scale = 1) {
      const shadow = div()
        .absolute()
        .left(px(2 * scale))
        .bottom(0)
        .w(px(10 * scale))
        .h(px(2 * scale))
        .bg(SHADOW[dark ? "dark" : "light"]);
      const mine = letters.map((letter) => 0xe000 + letter);
      return box(id, x, y + scale, SMALL * scale, SMALL * scale)
        .child(shadow)
        .child(text(`${id}-picture`, mine, ms, { family: SMALL_FAMILY, em: SMALL * scale }));
    },
  };
}
