// A stand-in for Herdr's `gpui-base` module: see support/stubs/gpui-kit/index.js, which every mod shares.
import { element } from "gpui-kit";

export const h_flex = () => element("h_flex");
export const v_flex = () => element("v_flex");
// Imported by the panel's views, and drawn by none the tests draw.
export const TextView = {};
export const ScrollHandle = { new: () => ({ scroll_to_item: () => {} }) };
export const Editor = {};
export const EditorState = {};
