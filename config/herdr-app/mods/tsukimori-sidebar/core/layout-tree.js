// Finding things in the shown layout's tree: a node's width by its id, and whether a mod's view is placed in it.

import { isRecord } from "./json.js";

/**
 * @param {unknown} root the layout tree
 * @param {string} id
 * @returns {number | undefined} the node's `size.px`, when it has one
 */
export function pixelSize(root, id) {
  if (!isRecord(root)) return undefined;
  if (root.id === id) return isRecord(root.size) && typeof root.size.px === "number" ? root.size.px : undefined;
  if (!Array.isArray(root.children)) return undefined;
  for (const child of root.children) {
    const found = pixelSize(child, id);
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * @param {unknown} root the layout tree
 * @param {string} mod
 * @param {string} view
 * @returns {boolean} whether a block that is not hidden shows that view of the mod
 */
export function hasView(root, mod, view) {
  if (!isRecord(root) || root.hidden === true) return false;
  const { content } = root;
  if (isRecord(content) && content.mod === mod && isRecord(content.props) && content.props.view === view) return true;
  return Array.isArray(root.children) && root.children.some((child) => hasView(child, mod, view));
}
