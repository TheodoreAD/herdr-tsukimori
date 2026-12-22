// The toolbar's buttons: what a layout's `props.buttons` may say, checked once into plain records.
// A definition that cannot be used is left out and named in `problems`, never half-kept: a button that
// does nothing when clicked is worse than one that is missing and reported.

import { isRecord } from "./json.js";
import { findNode } from "./layout-tree.js";

/** @import { PanelAction } from "./layout-tree.js" */

/**
 * @typedef {object} CommandAction
 * @property {"command"} type
 * @property {string} name an app command, or another mod's `<mod>.<command>`
 * @property {Readonly<Record<string, unknown>>} args
 */

/** @typedef {PanelAction | CommandAction} Action */

/**
 * @typedef {object} Button
 * @property {string} id the arrangement is saved by it, so it must not change
 * @property {string} label the id until something better is known, when the layout gives none
 * @property {true} [unnamed] the layout gives no label, so a panel's own title is used (`withLabels`)
 * @property {string | undefined} icon a bundled icon's name, or an svg path under the app's folder
 * @property {string | undefined} tooltip hover text; the label when absent
 * @property {string | undefined} group a separator is drawn where the group changes
 * @property {string | undefined} whenNode the button shows only while this layout node exists and is not hidden
 * @property {string} [whenFile] the button shows only while this file exists; `~/` is the home folder
 * @property {string} [hint] what to tell the person, once, when that file is missing
 * @property {Action} action
 */

/** The folder the bundled icons are in, under the app's folder. */
export const ICON_FOLDER = "mods/tsukimori-toolbar/icons";

/**
 * @param {string} icon a bundled icon's name (`file`), or a path under the app's folder (`mods/x/icon.svg`)
 * @returns {string} the path `svg()` is given
 */
export function iconPath(icon) {
  return icon.includes("/") ? icon : `${ICON_FOLDER}/${icon}.svg`;
}

/** What the toolbar offers when the layout gives no `buttons`: the two panels Herdr's own layouts have. */
export const DEFAULT_BUTTONS = Object.freeze([
  {
    id: "files",
    label: "Files",
    icon: "file",
    when: { node: "files" },
    action: { type: "panel", container: "panel", stack: "panel-body", target: "files" },
  },
  {
    id: "changes",
    label: "Changes",
    icon: "changes",
    when: { node: "changes" },
    action: { type: "panel", container: "panel", stack: "panel-body", target: "changes" },
  },
]);

/**
 * @param {Record<string, unknown>} source
 * @param {string} key
 * @returns {string | undefined} the key's value when it is a non-empty string
 */
function text(source, key) {
  const value = source[key];
  return typeof value === "string" && value !== "" ? value : undefined;
}

/**
 * @param {unknown} raw
 * @returns {Action | string} the action, or what is wrong with it
 */
function parseAction(raw) {
  if (!isRecord(raw)) return "has no action";
  if (raw.type === "panel") {
    const container = text(raw, "container");
    const stack = text(raw, "stack");
    const target = text(raw, "target");
    if (container === undefined || stack === undefined || target === undefined) {
      return 'a "panel" action needs container, stack and target';
    }
    return { type: "panel", container, stack, target };
  }
  if (raw.type === "command") {
    const name = text(raw, "name");
    if (name === undefined) return 'a "command" action needs a name';
    const args = raw.args === undefined ? {} : raw.args;
    if (!isRecord(args)) return "the command's args must be an object";
    return { type: "command", name, args };
  }
  return `the action type ${JSON.stringify(raw.type)} is not "panel" or "command"`;
}

/**
 * Checks a layout's button definitions. Order is kept; a repeated id keeps its first definition.
 * @param {unknown} raw `props.buttons`; undefined or null for the defaults
 * @returns {{ buttons: Button[], problems: string[] }}
 */
export function parseButtons(raw) {
  /** @type {string[]} */
  const problems = [];
  const given = raw == null ? DEFAULT_BUTTONS : raw;
  if (!Array.isArray(given)) return { buttons: [], problems: ["buttons must be a list"] };
  /** @type {Button[]} */
  const buttons = [];
  given.forEach((entry, index) => {
    if (!isRecord(entry)) {
      problems.push(`button ${index + 1} is not an object`);
      return;
    }
    const id = text(entry, "id");
    const name = id === undefined ? `button ${index + 1}` : `button "${id}"`;
    if (id === undefined) {
      problems.push(`${name} has no id`);
      return;
    }
    if (buttons.some((button) => button.id === id)) {
      problems.push(`${name} is defined twice; the first one is kept`);
      return;
    }
    const action = parseAction(entry.action);
    if (typeof action === "string") {
      problems.push(`${name}: ${action}`);
      return;
    }
    const when = isRecord(entry.when) ? entry.when : {};
    const whenNode = text(when, "node");
    const whenFile = text(when, "file");
    if (entry.when !== undefined && whenNode === undefined && whenFile === undefined) {
      problems.push(`${name}: when must be { "node": "<layout node id>" } or { "file": "<path>" }`);
      return;
    }
    const label = text(entry, "label");
    buttons.push({
      id,
      label: label ?? id,
      unnamed: label === undefined ? true : undefined,
      icon: text(entry, "icon"),
      tooltip: text(entry, "tooltip"),
      group: text(entry, "group"),
      whenNode,
      whenFile,
      hint: text(when, "hint"),
      action,
    });
  });
  return { buttons, problems };
}

/**
 * @param {readonly Button[]} buttons
 * @param {unknown} root the layout
 * @param {ReadonlySet<string>} files the `when` files that are known to exist, as the layout writes them
 * @returns {Button[]} the buttons whose `when` holds now
 */
export function shownButtons(buttons, root, files) {
  return buttons.filter((button) => {
    if (button.whenFile !== undefined && !files.has(button.whenFile)) return false;
    if (button.whenNode === undefined) return true;
    const node = findNode(root, button.whenNode);
    return node !== undefined && node.hidden !== true;
  });
}

/**
 * The mods whose panels have a button with no label of its own.
 * @param {readonly Button[]} buttons
 * @param {unknown} root the layout
 * @returns {Record<string, string>} each such button's id and the mod its panel shows
 */
export function unnamedPanels(buttons, root) {
  /** @type {Record<string, string>} */
  const mods = {};
  for (const button of buttons) {
    if (button.unnamed !== true || button.action.type !== "panel") continue;
    const content = findNode(root, button.action.target)?.content;
    const mod = isRecord(content) ? text(content, "mod") : undefined;
    if (mod !== undefined) mods[button.id] = mod;
  }
  return mods;
}

/**
 * @param {readonly Button[]} buttons
 * @param {unknown} labels a label for each button id that has none in the layout
 * @returns {Button[]}
 */
export function withLabels(buttons, labels) {
  const given = isRecord(labels) ? labels : {};
  return buttons.map((button) =>
    button.unnamed === true ? { ...button, label: text(given, button.id) ?? button.label } : button,
  );
}
