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

/** @typedef {{ name: "layout.select" | "layout.show", args: Record<string, string> }} Step an app command */

/**
 * @param {unknown} node
 * @param {string} mod
 * @returns {Record<string, unknown>[]} the nodes from `node` down to the block that shows the mod itself, not one of its
 *   named views; empty when there is none
 */
function pathTo(node, mod) {
  if (!isRecord(node)) return [];
  const { content } = node;
  if (isRecord(content) && content.mod === mod && !(isRecord(content.props) && content.props.view)) return [node];
  for (const child of Array.isArray(node.children) ? node.children : []) {
    const found = pathTo(child, mod);
    if (found.length > 0) return [node, ...found];
  }
  return [];
}

/**
 * How to bring a mod's panel on screen.
 * @param {unknown} root the layout tree
 * @param {string} mod
 * @returns {{ panel: string, steps: Step[] } | null} `panel` is the id it is selected by; null when no stack of the layout
 *   has it
 */
export function stepsTo(root, mod) {
  const path = pathTo(root, mod);
  /** @type {Step[]} */
  const steps = [];
  let panel = "";
  for (const [index, node] of path.entries()) {
    const child = path[index + 1];
    if (node.type !== "stack" || child === undefined) continue;
    panel = String(child.id);
    steps.push({ name: "layout.select", args: { stack: String(node.id), child: panel } });
  }
  if (panel === "") return null;
  for (const node of path) if (node.hidden === true) steps.push({ name: "layout.show", args: { id: String(node.id) } });
  return { panel, steps };
}
