// What is known of programs, whichever shell starts them: how many of their first words say what they do,
// which only look or tidy up, and which only run another. `git`, `gh` and `uv` are the same on every
// system; what differs between the shells is in shells.js.

/**
 * How much a step says about what a command is for. Of a chain the highest is shown.
 * @enum {number}
 */
export const RANK = {
  /** gets things ready, or prints: `cd`, `export`, `sleep` */
  ready: 0,
  /** only looks: `cat`, `git status` */
  look: 1,
  /** moves files about: `mkdir`, `git add` */
  tidy: 2,
  /** a program written into the command, which only its description can name */
  inline: 3,
  /** does the work */
  act: 4,
};

/** @param {string} words */
export const setOf = (words) => new Set(words.split(" ").filter(Boolean));

/** @type {ReadonlySet<string>} */
const NONE = new Set();

/**
 * How a program is read.
 * @typedef {object} Program
 * @property {number} verbs how many words after its name say what it does
 * @property {ReadonlySet<string>} takes the options before those words that take a word of their own
 * @property {ReadonlySet<string>} leads verbs that only introduce the one that counts, as `compose` in Docker
 * @property {ReadonlySet<string>} drops words left out, as they say nothing
 */

/**
 * @param {number} verbs
 * @param {{ takes?: string, leads?: string, drops?: string }} [more]
 * @returns {Program}
 */
const program = (verbs, { takes = "", leads = "", drops = "" } = {}) => ({
  verbs,
  takes: takes ? setOf(takes) : NONE,
  leads: leads ? setOf(leads) : NONE,
  drops: drops ? setOf(drops) : NONE,
});

const PACKAGES = program(1, { leads: "run exec", takes: "--prefix -C --dir --cwd -w --workspace --filter" });
const INVOKE = program(1, { takes: "-r --search-root -c --collection -f --config" });
const CONTAINERS = program(1, {
  leads: "compose container image volume network buildx",
  takes: "-H --host -c --context -f --file -p --project-name",
});
const PLAIN = program(1);

/** @type {ReadonlyMap<string, Program>} */
const PROGRAMS = new Map([
  ["git", program(1, { leads: "worktree stash remote submodule bisect", takes: "-C -c --git-dir --work-tree" })],
  ["gh", program(2, { takes: "-R --repo" })],
  ["az", program(2)],
  ["aws", program(2, { takes: "--profile --region" })],
  ["gcloud", program(2, { takes: "--project" })],
  ["inv", INVOKE],
  ["invoke", INVOKE],
  ["docker", CONTAINERS],
  ["podman", CONTAINERS],
  ["kubectl", program(1, { leads: "rollout config", takes: "-n --namespace --context --kubeconfig" })],
  ["helm", program(1, { takes: "-n --namespace --kube-context" })],
  ["uv", program(1, { leads: "pip tool python", takes: "--directory --project --color" })],
  ["npm", PACKAGES],
  ["pnpm", PACKAGES],
  ["yarn", PACKAGES],
  ["dotnet", program(1, { leads: "tool ef nuget" })],
  ["cargo", program(1, { takes: "--manifest-path" })],
  ["go", program(1, { leads: "mod", takes: "-C" })],
  ["terraform", program(1, { leads: "state workspace" })],
  ["systemctl", program(1)],
  ["herdr-app", program(1, { drops: "do" })],
  ...(
    "make just nox tox pip pipx poetry hatch apt apt-get brew snap scoop winget choco hc claude codex skills direnv " +
    "alembic ansible vagrant wrangler vercel mise asdf"
  )
    .split(" ")
    .map((name) => /** @type {[string, Program]} */ ([name, PLAIN])),
  ..."pytest ruff tsc eslint prettier biome jest vitest msbuild basedpyright pyright pyrefly mypy"
    .split(" ")
    .map((name) => /** @type {[string, Program]} */ ([name, program(0)])),
]);

/** @param {string} name @returns {Program | undefined} */
export const programOf = (name) => PROGRAMS.get(name);

const LOOKS = setOf(
  "cat bat ls dir type head tail less more rg grep egrep fgrep fd find findstr sed awk wc jq yq diff cmp stat file which " +
    "where whence tree ps pgrep du df sort uniq cut tr column basename dirname realpath readlink strings xxd od id " +
    "uname env whoami hostname fc-list sha256sum md5sum tasklist systeminfo",
);
const TIDIES = setOf("mkdir touch cp mv rm rmdir ln chmod chown del copy move ren xcopy robocopy md rd");
const LOOKING_VERBS = setOf(
  "status log diff show fetch view list ls get checks check scan watch help version info inspect logs blame describe " +
    "interpret-trailers rev-parse rev-list ls-remote ls-files ls-tree merge-base cat-file for-each-ref shortlog reflog grep search top",
);
const TIDYING_VERBS = setOf("add stage restore");
const LOOKING_OPTIONS = setOf("--help --version --list -V");

/**
 * What a program with these words does.
 * @param {string} name in lower case
 * @param {readonly string[]} verbs
 * @param {readonly string[]} args
 * @returns {number}
 */
export function rankOfProgram(name, verbs, args) {
  if (name === "sed" && args.some((arg) => /^(?:-[a-z]*i|--in-place)/u.test(arg))) return RANK.act;
  if (LOOKS.has(name)) return RANK.look;
  if (TIDIES.has(name)) return RANK.tidy;
  const verb = verbs.at(-1) ?? "";
  if (LOOKING_VERBS.has(verb) || args.some((arg) => LOOKING_OPTIONS.has(arg))) return RANK.look;
  return TIDYING_VERBS.has(verb) ? RANK.tidy : RANK.act;
}

/**
 * A program that only runs the one written after it.
 * @typedef {object} Wrapper
 * @property {string} [word] the word that makes it one: `uv run`, but not `uv sync`
 * @property {ReadonlySet<string>} takes its options that take a word
 * @property {RegExp} [skips] a word of its own before the program: the seconds of `timeout`
 */

/** @type {ReadonlyMap<string, Wrapper>} */
const WRAPPERS = new Map([
  ["env", { takes: setOf("-u --unset -C --chdir") }],
  ["sudo", { takes: setOf("-u --user -g --group") }],
  ["timeout", { takes: setOf("-s --signal -k --kill-after"), skips: /^[\d.]+[smhd]?$/u }],
  ["nice", { takes: setOf("-n") }],
  ["time", { takes: setOf("-f --format -o --output") }],
  ["xargs", { takes: setOf("-n -P -I -d -L") }],
  ["wsl", { takes: setOf("-d --distribution -u --user --cd") }],
  ["cmd", { takes: NONE, skips: /^\/[ck]$/iu }],
  [
    "uv",
    {
      word: "run",
      takes: setOf(
        "--with --with-requirements --from --python -p --project --package --extra --group --directory --env-file",
      ),
    },
  ],
  ["poetry", { word: "run", takes: NONE }],
  ["fnm", { word: "exec", takes: setOf("--using") }],
  ["pnpm", { word: "dlx", takes: NONE }],
  ["npx", { takes: setOf("-p --package") }],
  ["uvx", { takes: setOf("--from --with --python -p") }],
  ..."command builtin exec nohup doas stdbuf setsid noglob bunx"
    .split(" ")
    .map((name) => /** @type {[string, Wrapper]} */ ([name, { takes: NONE }])),
]);

/**
 * Words with the options before the first other word left out, each with the word it takes.
 * @param {readonly string[]} words
 * @param {ReadonlySet<string>} takes
 * @returns {string[]}
 */
export function pastOptions(words, takes) {
  let at = 0;
  while (words[at]?.startsWith("-") && words[at] !== "-") {
    if (words[at] === "--") return words.slice(at + 1);
    at += takes.has(words[at]) ? 2 : 1;
  }
  return words.slice(at);
}

/**
 * @param {string} name in lower case
 * @param {readonly string[]} args
 * @returns {string[] | null} the command it runs, or null where it runs none
 */
export function wrappedBy(name, args) {
  const wrapper = WRAPPERS.get(name);
  if (wrapper === undefined || (wrapper.word !== undefined && args[0] !== wrapper.word)) return null;
  let inner = pastOptions(wrapper.word === undefined ? args : args.slice(1), wrapper.takes);
  if (wrapper.skips?.test(inner[0] ?? "")) inner = inner.slice(1);
  if (inner.length === 0) return null;
  const [only = ""] = inner;
  const isOneString = inner.length === 1 && /^(["']).*\1$/su.test(only);
  return isOneString ? only.slice(1, -1).split(/\s+/u) : inner; // `cmd /c "npm run build"`
}
