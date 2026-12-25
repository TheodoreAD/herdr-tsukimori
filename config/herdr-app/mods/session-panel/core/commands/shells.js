// What is different between the shells an agent writes commands in, behind one interface: how a variable
// is set and named, what a command looks like, and the commands that belong to the shell itself. gist.js
// asks a `Shell` and knows neither. One more shell is one more object here.

import { RANK, setOf } from "./programs.js";

/**
 * @typedef {object} Assigned
 * @property {string} name
 * @property {string} value
 * @property {string[]} rest the command that follows: `A=1 make`, or the one whose output is kept: `$x = git log`
 */

/**
 * @typedef {object} Shell
 * @property {ReadonlySet<string>} leads words a command may follow, as `then`
 * @property {ReadonlySet<string>} passes words that start something that runs nothing, as `for x in y`
 * @property {(words: readonly string[]) => Assigned | null} assigned what a command starts by setting
 * @property {(word: string) => string | null} variable the name, where a word is a variable and nothing else
 * @property {(word: string) => boolean} runs whether an unquoted first word can be a program
 * @property {boolean} needsCall whether a string or a variable runs only after `&`, else it is a value
 * @property {(words: readonly string[]) => string[] | null} wrapped the command that one of the shell's own runs
 * @property {(name: string) => number | null} rank of one of the shell's own commands, by its name in lower case
 * @property {(name: string) => boolean} filters whether it only passes on what is piped to it
 * @property {(name: string, args: readonly string[]) => string | null} writes the file a command of that
 *   name writes, empty where it cannot be told, or null where it is no writer
 */

/** @param {string} text */
export const unquoted = (text) => text.replace(/^(["'])([\s\S]*)\1$/u, "$2");

const HAS_A_LETTER = /\p{L}/u;
const NOT_IN_A_NAME = /[\s"'`()<>|;&*?=,$[\]{}]/u;
/** @param {string} word */
const looksLikeAProgram = (word) => HAS_A_LETTER.test(word) && !NOT_IN_A_NAME.test(word) && !word.startsWith("-");

const BASH_READY = setOf(
  "cd export set unset source . sleep echo printf true false : wait shift local declare typeset readonly return exit " +
    "trap read test [ [[ pwd pushd popd setopt unsetopt shopt alias unalias umask eval date mktemp",
);
const BASH_FILTERS = setOf("tee xargs less more");

/** @type {Shell} */
export const bash = {
  leads: setOf("if elif else then do while until ! {"),
  passes: setOf("for select case esac done fi function break continue"),
  assigned(words) {
    const found = /^([\p{L}_][\p{L}\p{N}_]*)\+?=([\s\S]*)$/u.exec(words[0] ?? "");
    return found && { name: found[1], value: unquoted(found[2]), rest: words.slice(1) };
  },
  variable: (word) => /^\$\{?([\p{L}_][\p{L}\p{N}_]*)\}?$/u.exec(word)?.[1] ?? null,
  runs: looksLikeAProgram,
  needsCall: false,
  wrapped: () => null,
  rank: (name) => (BASH_READY.has(name) ? RANK.ready : null),
  filters: (name) => BASH_FILTERS.has(name),
  writes: (name, args) => (name === "tee" ? (args.find((arg) => !arg.startsWith("-")) ?? "") : null),
};

// The aliases that sessions use, by what they stand for.
/** @type {ReadonlyMap<string, string>} */
const ALIASES = new Map([
  ["%", "foreach-object"],
  ["?", "where-object"],
  ["cd", "set-location"],
  ["sl", "set-location"],
  ["echo", "write-output"],
  ["sleep", "start-sleep"],
  ["gci", "get-childitem"],
  ["gc", "get-content"],
  ["gi", "get-item"],
  ["gcm", "get-command"],
  ["gps", "get-process"],
  ["sls", "select-string"],
  ["select", "select-object"],
  ["where", "where-object"],
  ["foreach", "foreach-object"],
  ["measure", "measure-object"],
  ["ni", "new-item"],
  ["ri", "remove-item"],
  ["iwr", "invoke-webrequest"],
  ["irm", "invoke-restmethod"],
  ["saps", "start-process"],
]);
/** @param {string} name */
const canonical = (name) => ALIASES.get(name) ?? name;

const PS_WRITERS = /^(?:set-content|add-content|out-file|tee-object)$/u;
const PS_FILE = /^-(?:path|literalpath|filepath)$/iu;
const PS_TAKES_A_WORD = /^-(?:encoding|value|width|inputobject|stream|delimiter|variable)$/iu;

/** @param {readonly string[]} args of a command that writes a file */
function written(args) {
  const named = args.findIndex((arg) => PS_FILE.test(arg));
  if (named >= 0) return args[named + 1] ?? "";
  if (args.some((arg) => /^-variable$/iu.test(arg))) return "";
  return args.find((arg, at) => !arg.startsWith("-") && !PS_TAKES_A_WORD.test(args[at - 1] ?? "")) ?? "";
}

const PS_READY =
  /^(?:new-object|write|out-null|set-location|push-location|pop-location|get-location|resolve-path|join-path|split-path|start-sleep|set-strictmode|set-variable|import-module|add-type|foreach-object|get-date|trap)(?:-|$)/u;
const PS_LOOKS =
  /^(?:get|select|test|measure|where|format|sort|compare|resolve|find|group|join|split|convert|convertto|convertfrom|out)-/u;
const PS_TIDIES = /^(?:new|copy|move|remove|rename|clear|set-content|add-content|out-file|tee-object)(?:-|$)/u;
const PS_FILTERS = /^(?:select|where|sort|measure|format|group|foreach|convertto|convertfrom|out|tee|join)-/u;

/**
 * The command `Start-Process` is given: its program, and the words of `-ArgumentList`.
 * @param {readonly string[]} args
 * @returns {string[] | null}
 */
function started(args) {
  /** @type {Record<string, string[]>} */
  const given = { "": [] };
  let option = "";
  for (const arg of args) {
    if (/^-\p{L}/u.test(arg)) {
      option = arg.toLowerCase();
      given[option] = [];
    } else given[option].push(arg);
  }
  const [first, ...others] = given[""];
  const file = given["-filepath"]?.[0] ?? first;
  if (file === undefined) return null;
  const list = given["-argumentlist"] ?? given["-args"] ?? (given["-filepath"] ? given[""] : others);
  const words = list
    .join(" ")
    .split(/,|(?<=["'])\s+(?=["'])/u)
    .flatMap((each) => unquoted(each.trim()).split(/\s+/u));
  return [unquoted(file), ...words.filter(Boolean)];
}

const PS_VALUE = /^(?:\.(?![^\\/]*[\\/])|@)|(?:^|\/)\d[\d.]*(?:[kmgtp]b)?$/iu;

/** @type {Shell} */
export const powershell = {
  leads: setOf("if elseif else while do until try catch finally process begin end"),
  passes: setOf("for foreach switch function param return throw break continue exit"),
  assigned(words) {
    // with no spaces, `$x="a"` or `$x=git log`, the variable, its sign and what follows are one word
    const joined = /^(\$[^=+\s-]+)([+-]?=)([\s\S]*)$/u.exec(words[0] ?? "");
    const spaced = joined ? [...joined.slice(1).filter(Boolean), ...words.slice(1)] : words;
    const [first = "", sign = "", ...rest] = spaced;
    if (!["=", "+=", "-="].includes(sign)) return null;
    const name = this.variable(first) ?? first;
    // `$x = "text"` keeps a value, `$x = git log` what a command says
    const isValue = /^["'$\d]/u.test(rest[0] ?? "");
    return { name, value: isValue && rest.length === 1 ? unquoted(rest[0]) : "", rest: isValue ? [] : rest };
  },
  variable: (word) =>
    /^\$\{?((?:(?:env|script|global|local):)?[\p{L}_][\p{L}\p{N}_]*)\}?$/iu.exec(word)?.[1].toLowerCase() ?? null,
  // `.Replace` is a method of what a bracket closed, `1MB` a number and `@name` splatted words
  runs: (word) => ALIASES.has(word) || (looksLikeAProgram(word) && !PS_VALUE.test(word)),
  needsCall: true,
  wrapped(words) {
    const name = canonical((words[0] ?? "").toLowerCase());
    return name === "start-process" ? started(words.slice(1)) : null;
  },
  rank(typed) {
    const name = canonical(typed);
    if (PS_READY.test(name)) return RANK.ready;
    if (PS_TIDIES.test(name)) return RANK.tidy;
    return PS_LOOKS.test(name) ? RANK.look : null;
  },
  filters: (name) => PS_FILTERS.test(canonical(name)),
  writes: (name, args) => (PS_WRITERS.test(canonical(name)) ? written(args) : null),
};
