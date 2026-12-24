// Written by `inv herdr.render-clearing` from tasks/clearing_sprites.py. Change that, not this.

export const FAMILY = "Tsukimori Clearing 2";
export const EM = 80; // pixels: the height of a letter, whatever the picture's own
export const SPIRITS = 0xe400; // the first spirit's letter; the rest as in shared/creature.js
export const GAIT = 8; // letters of one stride
export const STRIDE = 20; // pixels the stag covers in it
export const GROWTH = 6; // steps a patch of flowers grows in

/** The hooves that land in a stride: the step of the gait, and where, in pixels from the picture's left. */
export const LANDINGS = /** @type {const} */ ([
  [0, 20],
  [2, 44],
  [4, 23],
  [6, 42],
]);

/** Where the lanterns hang on the garland, in pixels from the picture's upper left. */
export const GARLAND = /** @type {const} */ ([
  [21, 9],
  [57, 21],
  [93, 30],
  [129, 37],
  [165, 40],
  [201, 40],
  [237, 37],
  [273, 30],
  [309, 21],
  [345, 9],
]);

/** By name: the first letter's code point, the number of frames, the width and the height in pixels. */
export const SPRITES = /** @type {const} */ ({
  stag: [0xe000, 8, 74, 74],
  "stag-left": [0xe008, 8, 74, 74],
  "stag-stand": [0xe010, 2, 74, 74],
  "stag-stand-left": [0xe012, 2, 74, 74],
  "flowers-0": [0xe014, 6, 27, 24],
  "flowers-1": [0xe01a, 6, 27, 24],
  "flowers-2": [0xe020, 6, 27, 24],
  "flowers-3": [0xe026, 6, 27, 24],
  "flowers-4": [0xe02c, 6, 27, 24],
  "flowers-5": [0xe032, 6, 27, 24],
  "flowers-6": [0xe038, 6, 27, 24],
  "flowers-7": [0xe03e, 6, 27, 24],
  "flowers-8": [0xe044, 6, 27, 24],
  "flowers-9": [0xe04a, 6, 27, 24],
  "firework-0": [0xe050, 8, 59, 59],
  "firework-1": [0xe058, 8, 59, 59],
  "firework-2": [0xe060, 8, 59, 59],
  "firework-3": [0xe068, 8, 59, 59],
  "firework-4": [0xe070, 8, 59, 59],
  "lantern-0": [0xe078, 2, 9, 15],
  "lantern-1": [0xe07a, 2, 9, 15],
  "lantern-2": [0xe07c, 2, 9, 15],
  "lantern-3": [0xe07e, 2, 9, 15],
  garland: [0xe080, 1, 366, 44],
  fire: [0xe081, 6, 27, 30],
  "stone-lantern": [0xe087, 4, 15, 24],
  firefly: [0xe08b, 4, 3, 3],
  star: [0xe08f, 4, 5, 5],
  step: [0xe093, 4, 3, 1],
  note: [0xe097, 2, 4, 4],
  mortar: [0xe099, 2, 11, 9],
  dumplings: [0xe09b, 1, 10, 9],
  lily: [0xe09c, 1, 14, 6],
});
