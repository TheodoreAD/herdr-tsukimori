// What a shell command does, in a word or two, for its closed row in the timeline: `git commit`, not the
// `export` or the `$x = …` it opens with. Of a chain it is the step that acts, where others only look or
// get things ready; those are kept beside it, to be counted.
//
// It reads the steps shell-layout.js makes, so it too is for the eye: a wrong guess names another step of
// the same command. The shells are behind the `Shell` interface (shells.js), and each step is read by its
// own, since one may run a program of the other: `wsl bash -lc "…"`.

import { pastOptions, programOf, RANK, rankOfProgram, wrappedBy } from "./programs.js";
import { bash, powershell, unquoted } from "./shells.js";

/** @import { Line } from "../shell-layout.js" */
/** @import { Shell } from "./shells.js" */

/**
 * @typedef {object} Gist
 * @property {string} does the program that matters, with its verb where it has one
 * @property {string[]} also what else the command runs, in its order and each once
 * @property {string} line the step `does` was taken from, its program by name and not by path
 */

/** @typedef {{ does: string, rank: number, line: string }} Found */
/**
 * @typedef {object} Simple
 * @property {string[]} words
 * @property {boolean} [piped] whether it is given what another prints
 * @property {boolean} [called] whether PowerShell's `&` stands before it
 * @property {boolean} [asked] whether it is in a `$(…)`, for the value it prints
 */

/** The longest name of a program with its verb, which stands before the description. */
export const DOES_CHARS = 24;
export const LINE_CHARS = 160;

const INTERPRETER = /^(?:python[\d.]*|py|node|deno|bun|ruby|perl|bash|zsh|sh|dash|pwsh|powershell)$/u;
const SHELL = /^(?:bash|zsh|sh|dash|pwsh|powershell)$/u;
const RUNS_TEXT = /^(?:-[a-z]*c|-command|-e|--eval|-p|--print)$/iu;
const SCRIPT_FILE = /\.(?:py|ps1|sh|bash|zsh|m?js|cjs|ts|rb|pl)$/iu;
const VERB = /^\p{L}[\p{L}\p{N}_.:-]*$/u;
const SCRIPT_VERB = /^[a-z][a-z-]*$/u;
const QUOTED_PATH = /^[^\s"'=(]*[\\/][^\s"'=(]+$/u;
const CUT_OUT = "…"; // what layout leaves of a string it shows as a block

/** @param {string} path @returns {string} what it names, without what only Windows adds */
const baseName = (path) => (path.split(/[\\/]/u).at(-1) ?? "").replace(/\.(?:exe|cmd|bat)$/iu, "");

/**
 * @param {string} text
 * @param {number} most
 */
const cut = (text, most) => (text.length > most ? `${text.slice(0, most - 1)}…` : text);

/**
 * The simple commands of a step: it holds several where it has a subshell, a `{ … }` or `$(…)`.
 * @param {readonly (readonly [string, string])[][]} words as pieces of role and text
 * @returns {Simple[]}
 */
function simpleCommands(words) {
  /** @type {Simple[]} */
  const found = [];
  /** @type {Simple} */
  let now = { words: [] };
  /** @type {string[]} what is open, innermost last */
  const open = [];
  /** @param {Partial<Simple>} [how] */
  const next = (how = {}) => {
    if (now.words.length > 0) found.push(now);
    now = { words: [], asked: open.includes("$("), ...how };
  };
  let isList = false; // inside `a=(…)`, whose words are values
  for (const pieces of words) {
    if (pieces.some(([role]) => role === "redir" || role === "comment")) continue;
    let text = "";
    const end = () => {
      if (text !== "") now.words.push(text);
      text = "";
    };
    for (const [role, piece] of pieces) {
      if (isList) {
        isList = piece !== ")";
        continue;
      }
      if (piece === "(" && text.endsWith("=")) {
        isList = true;
        continue;
      }
      const sets = role === "op" && /^[+-]?=$/u.test(piece);
      if (sets) {
        end();
        now.words.push(piece);
      } else if (role === "op" || role === "punct") {
        end();
        if (/[({]$/u.test(piece)) open.push(piece);
        else if (piece === ")" || piece === "}") open.pop();
        next({ piped: piece.startsWith("|") && piece !== "||", called: piece === "&" });
      } else text += piece;
    }
    end();
  }
  next();
  return found;
}

/**
 * The function a step defines: `run() {`, `function Test-It {`.
 * @param {readonly (readonly [string, string])[][]} words
 * @returns {string} its name, or nothing
 */
function defined(words) {
  const first = words[0] ?? [];
  if (first[0]?.[1] === "function") return words[1]?.[0]?.[1] ?? "";
  return first[1]?.[1] === "(" && first[0]?.[0] === "cmd" && first[2]?.[1] === ")" ? first[0][1] : "";
}

/** Reads the steps of one command in turn, and remembers what they set. */
class Reader {
  constructor() {
    /** @type {Map<string, string>} */
    this.variables = new Map();
    /** @type {Map<string, Found[]>} what each function of the command's own runs */
    this.functions = new Map();
  }

  /**
   * @param {Simple} simple
   * @param {Shell} shell
   * @returns {Found[]}
   */
  read(simple, shell) {
    const words = this.bare(simple.words, shell);
    const [first = "", ...args] = words;
    const own = this.functions.get(first);
    if (own !== undefined) {
      // known by the program it is given to run, else by those it runs itself
      const at = args.findIndex((word) => programOf(word) !== undefined);
      return at < 0 ? own : this.found(args.slice(at), shell);
    }
    if (first === "" || shell.passes.has(first)) return [];
    const quoted = /^["']/u.test(first);
    const program = this.known(first, shell);
    if (shell.needsCall && !simple.called && (quoted || unquoted(first).startsWith("$"))) return [];
    if (program.startsWith("$")) {
      // a variable nobody set here, often an interpreter's path: the script after it says more
      const script = unquoted(args[0] ?? "");
      return SCRIPT_FILE.test(script) ? this.found([script, ...args.slice(1)], shell) : [];
    }
    const resolved = program !== first && !quoted;
    if (!(resolved || (quoted ? simple.called || QUOTED_PATH.test(program) : shell.runs(program)))) return [];
    const found = this.found([program, ...args], shell);
    if (simple.piped) return found.filter(({ does, rank }) => rank !== RANK.look && !shell.filters(does.toLowerCase()));
    // what is asked for a value is no more than a look, beside the command that uses it
    return simple.asked ? found.map((one) => ({ ...one, rank: Math.min(one.rank, RANK.look) })) : found;
  }

  /**
   * @param {string} word
   * @param {Shell} shell
   * @returns {string} the word without quotes, or what the variable it names was set to
   */
  known(word, shell) {
    const plain = unquoted(word);
    const name = shell.variable(plain);
    return (name !== null && this.variables.get(name)) || plain;
  }

  /**
   * The command without what is written before it: `A=1`, `then`, `timeout 60`, `uv run`.
   * @param {readonly string[]} words
   * @param {Shell} shell
   * @returns {string[]}
   */
  bare(words, shell) {
    let rest = [...words];
    while (rest.length > 0) {
      const set = shell.assigned(rest);
      if (set !== null) this.variables.set(set.name, set.value);
      const inner =
        set?.rest ??
        (shell.leads.has(rest[0])
          ? rest.slice(1)
          : (shell.wrapped(rest) ?? wrappedBy(baseName(rest[0]).toLowerCase(), rest.slice(1))));
      if (inner === null) break;
      rest = inner;
    }
    return rest;
  }

  /**
   * @param {readonly string[]} words a program and its words
   * @param {Shell} shell
   * @returns {Found[]}
   */
  found([program, ...args], shell) {
    const name = baseName(program) || program;
    const line = [name, ...args].join(" ");
    const known = name.toLowerCase();
    if (INTERPRETER.test(known)) return this.interpreted(known, args, line, shell);
    const verbs = SCRIPT_FILE.test(name)
      ? args.slice(0, 1).filter((arg) => SCRIPT_VERB.test(arg))
      : verbsOf(known, args);
    const rank = shell.rank(known) ?? rankOfProgram(known, verbs, args);
    return [{ does: [name, ...verbs].join(" "), rank, line }];
  }

  /**
   * What an interpreter runs: a script, a module, or a program written into the command.
   * @param {string} name
   * @param {readonly string[]} args
   * @param {string} line
   * @param {Shell} shell
   * @returns {Found[]}
   */
  interpreted(name, args, line, shell) {
    // The first that says what is run: after a script's name, `-m` and `-c` are the script's own.
    // A variable nobody can read stands where the script does, and hides what it takes, as `-m "message"`.
    const at = args.findIndex(
      (arg) =>
        arg === "-m" ||
        RUNS_TEXT.test(arg) ||
        SCRIPT_FILE.test(this.known(arg, shell)) ||
        this.known(arg, shell).startsWith("$"),
    );
    const telling = args[at] ?? "";
    if (this.known(telling, shell).startsWith("$") && !SCRIPT_FILE.test(this.known(telling, shell)))
      return [{ does: name, rank: RANK.act, line }];
    const module = telling === "-m" ? args[at + 1] : undefined;
    if (module !== undefined) return this.found([module, ...args.slice(at + 2)], shell);
    const isText = RUNS_TEXT.test(telling);
    if (at >= 0 && !isText) return this.found([this.known(telling, shell), ...args.slice(at + 1)], shell);
    if (args.length > 0 && args.every((arg) => /^(?:-V|--version|--help|-h)$/u.test(arg)))
      return [{ does: name, rank: RANK.look, line }];
    if (!SHELL.test(name)) return [{ does: name, rank: RANK.inline, line }];
    // A shell's program follows as steps of its own, unless it was short enough to stay in its string.
    const inside = unquoted(args[at + 1] ?? "");
    const other = name === "pwsh" || name === "powershell" ? powershell : bash;
    const inner =
      isText && inside !== CUT_OUT && !/[;|&{}]/u.test(inside) ? this.read({ words: inside.split(/\s+/u) }, other) : [];
    return inner.length > 0 ? inner : [{ does: name, rank: RANK.ready, line }];
  }
}

/**
 * @param {string} name
 * @param {readonly string[]} args
 * @returns {string[]} the words after a program's name that say what it does
 */
function verbsOf(name, args) {
  const program = programOf(name);
  if (program === undefined) return [];
  /** @type {string[]} */
  const verbs = [];
  let wanted = program.verbs;
  for (const word of pastOptions(args, program.takes)) {
    if (wanted === 0 || !VERB.test(word)) break;
    if (program.drops.has(word)) continue;
    verbs.push(word);
    if (!program.leads.has(word)) wanted -= 1;
  }
  return verbs;
}

/**
 * @param {readonly Line[]} lines a command as `layout` gives it
 * @param {boolean} isPowerShell the shell the command itself is for
 * @returns {Gist | null} null where no step names a program
 */
export function commandGist(lines, isPowerShell) {
  const reader = new Reader();
  /** @type {Found[]} */
  const found = [];
  /** @type {{ depth: number, runs: Found[] } | null} the function whose body is being read */
  let body = null;
  for (const line of lines) {
    if ("body" in line || line.words.length === 0) continue;
    if (body !== null && line.depth <= body.depth) body = null;
    const shell = (line.lang ? line.lang === "powershell" : isPowerShell) ? powershell : bash;
    const name = defined(line.words);
    if (name !== "") {
      body = { depth: line.depth, runs: [] };
      reader.functions.set(name, body.runs);
    }
    const commands = simpleCommands(line.words).slice(name === "" ? 0 : 1);
    if (line.op === "|" && commands[0]) commands[0].piped = true;
    for (const command of commands) (body?.runs ?? found).push(...reader.read(command, shell));
  }
  const top = Math.max(...found.map((one) => one.rank));
  const chosen = found.find((one) => one.rank === top);
  if (chosen === undefined) return null;
  const others = found.filter((one) => one.rank > RANK.ready && one.does !== chosen.does);
  return {
    does: cut(chosen.does, DOES_CHARS),
    also: [...new Set(others.map((one) => cut(one.does, DOES_CHARS)))],
    line: cut(chosen.line.replace(/\s+/gu, " "), LINE_CHARS),
  };
}
