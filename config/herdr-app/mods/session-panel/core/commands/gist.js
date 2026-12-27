// What a shell command does, in a few words, for its closed row in the timeline: `git commit`, not the
// `export` or the `$x = …` it opens with. Of a chain the step that matters most is the main one, and the
// others that act are kept around it in their order. A step that only looks is left out beside one that
// acts, or nearly every row would name a file being read.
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
 * @property {Ran[]} steps what the command runs, `does` among them, in its order and each once
 * @property {string} line the step `does` was taken from, its program by name and not by path
 */

/**
 * @typedef {object} Ran
 * @property {string} does
 * @property {boolean} main whether it is the one the gist is named after
 * @property {When} when whether it is run for each of several, or only on a condition
 */

/** @typedef {"" | "each" | "if"} When */
/** @typedef {{ does: string, rank: number, line: string, when?: When }} Found */
/**
 * The blocks that are open, which go on from one line of a command to the next.
 * @typedef {object} Blocks
 * @property {When[]} open innermost last
 * @property {When} next what the next `{` opens
 */
/**
 * @typedef {object} Simple
 * @property {string[]} words
 * @property {boolean} [piped] whether it is given what another prints
 * @property {boolean} [called] whether PowerShell's `&` stands before it
 * @property {boolean} [asked] whether it is in a `$(…)`, for the value it prints
 * @property {When} [when]
 * @property {string} [into] the file its output is redirected to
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
const INTO_A_FILE = /^(?:[1*&])?>>?\|?$/u; // not `2>`, whose file is only for what went wrong
const NOWHERE = /^(?:\$null|\/dev\/null|nul)$/iu;
/** @type {ReadonlyMap<string, When>} the words before a PowerShell block that say when it runs */
const OPENERS = new Map([
  ...["foreach", "for", "while", "do", "foreach-object", "%"].map((word) => /** @type {const} */ ([word, "each"])),
  ...["if", "elseif", "else", "switch"].map((word) => /** @type {const} */ ([word, "if"])),
]);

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
 * @param {Blocks} blocks
 * @param {boolean} isPowerShell
 * @returns {Simple[]}
 */
function simpleCommands(words, blocks, isPowerShell) {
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
  let redirect = ""; // one whose file is the next word
  for (const pieces of words) {
    if (pieces.some(([role]) => role === "comment")) continue;
    const redirected = pieces.findIndex(([role]) => role === "redir");
    if (redirected >= 0 || redirect !== "") {
      const sign = redirected >= 0 ? pieces[redirected][1] : redirect;
      const file = pieces
        .slice(redirected + 1)
        .map(([, piece]) => piece)
        .join("");
      redirect = file === "" && !/&[\d-]$/u.test(sign) ? sign : "";
      if (file !== "" && INTO_A_FILE.test(sign) && !NOWHERE.test(unquoted(file))) now.into = file;
      continue;
    }
    if (!isPowerShell) bashBlock(pieces, now, blocks);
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
        if (isPowerShell) braceBlock(piece, open, blocks);
        next({ piped: piece.startsWith("|") && piece !== "||", called: piece === "&" });
      } else text += piece;
    }
    end();
    now.when = blocks.open.findLast((kind) => kind !== "") ?? "";
    if (isPowerShell) blocks.next = OPENERS.get(now.words.at(-1)?.toLowerCase() ?? "") ?? blocks.next;
  }
  next();
  return found;
}

/**
 * A PowerShell block is what stands between braces, and the word before them says when it runs.
 * @param {string} piece an operator or a bracket
 * @param {readonly string[]} open the brackets the piece is in, itself among them
 * @param {Blocks} blocks
 */
function braceBlock(piece, open, blocks) {
  if (piece === "}") blocks.open.pop();
  else if (piece.endsWith("{")) {
    // one within the brackets of a condition, as in `if (… | Where-Object { … }) {`, is not its block
    const inBrackets = open.at(-2)?.endsWith("(") ?? false;
    blocks.open.push(inBrackets ? "" : blocks.next);
    if (!inBrackets) blocks.next = "";
  }
}

/**
 * A bash block is between keywords, and what a `while` or an `if` asks is not inside it.
 * @param {readonly (readonly [string, string])[]} pieces a word
 * @param {Simple} now the command read so far
 * @param {Blocks} blocks
 */
function bashBlock(pieces, now, blocks) {
  if (now.words.length > 0 && !/^(?:do|then|else)$/u.test(now.words.at(-1) ?? "")) return;
  const word = pieces.map(([, piece]) => piece).join("");
  if (word === "do") blocks.open.push("each");
  else if (word === "then") blocks.open.push("if");
  else if (word === "done" || word === "fi" || word === "elif") blocks.open.pop();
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
   * @param {string} file as it is written, or empty where it cannot be told
   * @param {Shell} shell
   * @returns {Found} the writing of a file, as a step
   */
  write(file, shell) {
    const name = baseName(this.known(file, shell));
    const told = name !== "" && name !== CUT_OUT && !name.startsWith("$");
    return { does: told ? `write ${name}` : "write", rank: RANK.tidy, line: "" };
  }

  /**
   * Adds the writing of a redirect's file, unless the command does work of its own and the file is its log.
   * What only looks is then what the file is made of, so it counts as much, save `cat`, which only hands on.
   * @param {Found[]} runs what the redirected command runs
   * @param {string} file
   * @param {Shell} shell
   */
  redirected(runs, file, shell) {
    if (runs.some((one) => one.rank > RANK.tidy)) return;
    for (const [at, one] of runs.entries())
      if (one.rank === RANK.look && one.does !== "cat") runs[at] = { ...one, rank: RANK.tidy };
    runs.push(this.write(file, shell));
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
    const file = shell.writes(known, args);
    if (file !== null) return [this.write(file, shell)];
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
  /** @type {Blocks} */
  const blocks = { open: [], next: "" };
  for (const line of lines) {
    if ("body" in line || line.words.length === 0) continue;
    if (body !== null && line.depth <= body.depth) body = null;
    const shell = (line.lang ? line.lang === "powershell" : isPowerShell) ? powershell : bash;
    const name = defined(line.words);
    if (name !== "") {
      body = { depth: line.depth, runs: [] };
      reader.functions.set(name, body.runs);
    }
    const commands = simpleCommands(line.words, blocks, shell === powershell).slice(name === "" ? 0 : 1);
    if (line.op === "|" && commands[0]) commands[0].piped = true;
    for (const command of commands) {
      const runs = reader.read(command, shell);
      if (command.into !== undefined) reader.redirected(runs, command.into, shell);
      (body?.runs ?? found).push(...runs.map((one) => ({ ...one, when: one.when || command.when })));
    }
  }
  const top = Math.max(...found.map((one) => one.rank));
  const chosen = found.find((one) => one.rank === top);
  if (chosen === undefined) return null;
  const least = top > RANK.look ? RANK.look : RANK.ready;
  /** @type {Map<string, Ran>} */
  const steps = new Map();
  for (const one of found) {
    const main = one.does === chosen.does;
    if (!(main || one.rank > least) || steps.has(one.does)) continue;
    steps.set(one.does, { does: cut(one.does, DOES_CHARS), main, when: one.when ?? "" });
  }
  return {
    does: cut(chosen.does, DOES_CHARS),
    steps: [...steps.values()],
    line: cut(chosen.line.replace(/\s+/gu, " "), LINE_CHARS),
  };
}
