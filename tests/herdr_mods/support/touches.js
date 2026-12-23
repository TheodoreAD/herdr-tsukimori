// What a mod's code touches, read from its text: the calls that reach out of it, the programs it starts, the folders
// under the home directory it names, the keys of Herdr's shared state. Each mod says the same in its `touches.json`,
// and `touches/touches.test.js` fails when the two differ, in either direction.
//
// It is a reader of text and no proof. It works because the mods are built one way: `herdr` and `fs/promises` are
// imported by name, a program is started through `run` or `exec`, and a path under the home directory begins with
// `host.home`. What cannot be read off that way (a program whose name is a variable) has to be named in the
// declaration by its file (`computed`), so a new one fails too. What a mod could use to hide something is refused outright.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Herdr's calls that do something outside the mod, or read something Herdr did not hand it. */
const REACHING = new Set([
  "exec",
  "hc",
  "readTextFile",
  "run",
  "setAgentOrder",
  "setShared",
  "watchFolder",
  "writeTextFile",
]);

/** What no mod here may use: the network, and code or modules made while it runs. */
const REFUSED = /\b(?:fetch|WebSocket|XMLHttpRequest|EventSource|eval|Function|require)\s*\(|\bimport\s*\(/gu;

/**
 * @typedef {object} Touches
 * @property {string[]} calls Herdr's own calls and those of `fs/promises` that reach out of the mod
 * @property {string[]} programs those it starts by a name written in the code
 * @property {string[]} computed the files that start a program, or run a command of Herdr's, whose name is not written there
 * @property {string[]} home the folders and files under the home directory it names
 * @property {string[]} keys those of Herdr's shared state and of its own local storage that it reads or writes
 * @property {boolean} types whether it types into a terminal (`hc send`), and so into whatever runs there
 * @property {boolean} clipboard whether it writes to the clipboard
 * @property {boolean} storage whether it keeps something in its local storage
 */

/**
 * @param {string} dir
 * @param {string} [below]
 * @returns {Record<string, string>} each .js file's text, by its path in the mod
 */
export function sourcesOf(dir, below = "") {
  /** @type {Record<string, string>} */
  const files = {};
  for (const entry of readdirSync(join(dir, below), { withFileTypes: true })) {
    const path = below === "" ? entry.name : `${below}/${entry.name}`;
    if (entry.isDirectory()) Object.assign(files, sourcesOf(dir, path));
    else if (entry.name.endsWith(".js")) files[path] = readFileSync(join(dir, path), "utf8");
  }
  return files;
}

/** @param {string} text @returns {string} without the comments that fill a line, and those after code */
function codeOf(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//gu, "")
    .split("\n")
    .filter((line) => !/^\s*\/\//u.test(line))
    .map((line) => line.replace(/\s\/\/ .*$/u, ""))
    .join("\n");
}

/** @param {Iterable<string>} values @returns {string[]} */
const sorted = (values) => [...new Set(values)].sort();

/** @param {string} code @param {RegExp} pattern @returns {string[]} the first group of each match */
const all = (code, pattern) => [...code.matchAll(pattern)].map((match) => match[1] ?? "");

/**
 * @param {Record<string, string>} files
 * @returns {Touches}
 */
export function touchesOf(files) {
  /** @type {Touches} */
  const found = { calls: [], programs: [], computed: [], home: [], keys: [], types: false, clipboard: false, storage: false };
  for (const [file, text] of Object.entries(files)) {
    const code = codeOf(text);
    for (const [, names, from] of code.matchAll(/import\s*\{([^}]*)\}\s*from\s*"(herdr|fs\/promises)"/gu)) {
      for (const name of (names ?? "").split(",").map((one) => one.trim().split(" ")[0] ?? "")) {
        if (name === "") continue;
        if (from === "fs/promises") found.calls.push(`fs.${name}`);
        else if (REACHING.has(name)) found.calls.push(name);
      }
    }
    // `run("git", …)` and `exec("gh", …)`; a name with a dot is a command of Herdr's own (`run("tab.select")`).
    found.programs.push(...all(code, /\b(?:run|exec)\(\s*"([^".\s]+)"/gu));
    found.programs.push(...all(code, /\bcommand:\s*"([^"\s]+)",\s*args\b/gu));
    found.programs.push(...all(code, /\bconst \w+ = "([\w-]+\.exe)"/gu));
    if (/\bhost\.(?:run|exec)\(\s*[^"\s)]/u.test(code)) found.computed.push(file);
    // A path goes on to its first variable part: `${host.home}/.codex/${name}` is `.codex`.
    for (const path of all(code, /\$\{(?:host\.)?home(?:\(\))?\}\/([^`"'$]*)/gu)) found.home.push(path.replace(/\/$/u, ""));
    found.keys.push(...all(code, /\b[A-Z_]*KEY = "([^"]+)"/gu), ...all(code, /\b(?:setShared|shared)\(\s*"([^"]+)"/gu));
    found.types ||= /\[\s*"send"/u.test(code);
    found.clipboard ||= code.includes("write_to_clipboard");
    found.storage ||= code.includes("localStorage");
  }
  return {
    ...found,
    calls: sorted(found.calls),
    programs: sorted(found.programs),
    computed: sorted(found.computed),
    home: sorted(found.home),
    keys: sorted(found.keys),
  };
}

/**
 * @param {Record<string, string>} files
 * @returns {string[]} each use of something no mod may use, as `file: what`
 */
export function refusedIn(files) {
  return Object.entries(files).flatMap(([file, text]) => [...codeOf(text).matchAll(REFUSED)].map(([what]) => `${file}: ${what}`));
}
