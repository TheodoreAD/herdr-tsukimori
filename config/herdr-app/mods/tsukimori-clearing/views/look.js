// The colours of what is written in the scene. The landscape has its own, in tasks/clearing_scenery.py.

const LOOK = /** @type {const} */ ({
  dark: {
    panel: "#0a1620",
    line: "#2c4a52",
    text: "#e9f2e4",
    dim: "#9db8ae",
    spot: "#b9e6b0",
    alarm: "#ff9a88",
    paper: "#0d1f28",
    sheet: "#fbf1d8",
    ink: "#5e1a14",
    pencil: "#80603f",
    press: "#ead9b4",
    beyond: "#070b1e",
    close: "#ffe3a3",
  },
  light: {
    panel: "#fdf8ec",
    line: "#c9d8b4",
    text: "#2f4038",
    dim: "#64786a",
    spot: "#fffbd6",
    alarm: "#b93322",
    paper: "#fffdf4",
    sheet: "#fffdf4",
    ink: "#7d2018",
    pencil: "#80603f",
    press: "#efe3c4",
    beyond: "#8a8cc3",
    close: "#8a5a12",
  },
});

/** @typedef {typeof LOOK["dark" | "light"]} Look */

/** @param {boolean} dark @returns {Look} */
export const lookOf = (dark) => LOOK[dark ? "dark" : "light"];
