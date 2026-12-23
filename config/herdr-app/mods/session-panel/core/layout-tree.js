// Whether the shown layout places a view of a mod. tsukimori-sidebar asks the same of its own views
// (its core/layout-tree.js); a mod cannot import another's file.

import { isRecord } from "../shared/json.js";

/**
 * @param {unknown} node a layout node, or the whole tree
 * @param {string} mod
 * @param {string} view
 * @returns {boolean} whether a block that is not hidden shows that view of the mod
 */
export function hasView(node, mod, view) {
  if (!isRecord(node) || node.hidden === true) return false;
  const { content } = node;
  if (isRecord(content) && content.mod === mod && isRecord(content.props) && content.props.view === view) return true;
  return Array.isArray(node.children) && node.children.some((child) => hasView(child, mod, view));
}
