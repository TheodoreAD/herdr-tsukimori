// Written by `inv herdr.render-clearing` from tasks/clearing_places.py. Change that, not this.

/** By name: its middle, half its width and height, half those of its light, its sign, and where somebody sits. */
export const PLACES = /** @type {const} */ ({
  fire: {
    middle: [374, 390],
    half: [104, 42],
    light: [128, 54],
    sign: [374, 352],
    seats: [
      [268, 382],
      [314, 360],
      [420, 358],
      [448, 382],
      [282, 407],
      [328, 426],
      [402, 426],
      [448, 408],
    ],
    beside: [[264, 432]],
  },
  pond: {
    middle: [526, 288],
    half: [100, 22],
    light: [100, 22],
    sign: [446, 320],
    seats: [
      [442, 283],
      [488, 297],
      [530, 282],
      [576, 296],
      [588, 278],
    ],
    beside: [
      [490, 328],
      [538, 328],
      [586, 328],
    ],
  },
  ring: {
    middle: [156, 356],
    half: [64, 34],
    light: [70, 42],
    sign: [210, 326],
    seats: [
      [134, 342],
      [178, 350],
      [132, 374],
      [178, 376],
      [154, 394],
    ],
    beside: [],
  },
  flowers: {
    middle: [592, 392],
    half: [62, 34],
    light: [62, 34],
    sign: [594, 355],
    seats: [
      [556, 384],
      [604, 382],
      [550, 411],
      [602, 412],
      [578, 432],
    ],
    beside: [],
  },
  fireflies: {
    middle: [300, 283],
    half: [62, 24],
    light: [70, 32],
    sign: [300, 256],
    seats: [
      [258, 281],
      [308, 275],
      [288, 301],
      [340, 297],
    ],
    beside: [[234, 305]],
  },
  stones: {
    middle: [164, 428],
    half: [52, 20],
    light: [52, 20],
    sign: [216, 422],
    seats: [
      [130, 424],
      [178, 434],
      [134, 450],
    ],
    beside: [[184, 456]],
  },
});
