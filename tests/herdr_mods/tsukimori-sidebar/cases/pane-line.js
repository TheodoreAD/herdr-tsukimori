// What the line over a pane says: core/pane-line.js.

const program = { name: "Claude Code", key: "claude", icon: null, tint: true, agent: true, shell: false };
const shell = { ...program, name: "pwsh", key: "shell", agent: false, shell: true };
const editor = { ...shell, name: "Neovim", key: "nvim", shell: false };
const pane = { pane: "p1", tab: "t", terminal: "t1", focused: true, title: "", name: null, cwd: "/work/api", program };
const agent = { address: "t1", pane: "p1", space: "s", space_name: "api", tab: "t", tab_name: "Rate limits", status: "idle", title: "Reading the limiter", seq: 1, pinned: false, focused: true, program };
const space = { id: "s", name: "api", folder: "/work/api", tabs: [{ id: "t", name: "Rate limits", named: true, settled: false }] };
const unnamed = { ...space, tabs: [{ id: "t", name: "pwsh", named: false, settled: false }] };

/** @param {object} [over] @param {object} [given] */
const at = (over = {}, given = {}) => {
  const mine = { ...pane, ...over };
  return [{ pane: mine, panes: [mine], agents: [agent], spaces: [space], home: "/home/me", nameBy: "tab", ...given }];
};
const said = { space: "api", agent: "t1", name: "Rate limits", detail: "" };

/** @type {import("../../golden-runner.js").GoldenCase[]} */
export const cases = [
  { name: "the home folder is a tilde", fn: "shortFolder", args: ["/home/me/", "/home/me"], expect: "~" },
  { name: "and so is the start of what is in it", fn: "shortFolder", args: ["C:\\Users\\Me\\work", "c:/users/me"], expect: "~/work" },
  { name: "a folder that only begins alike is another one", fn: "shortFolder", args: ["/home/meg/work", "/home/me"], expect: "/home/meg/work" },
  { name: "the space's own folder needs no word", fn: "strayFolder", args: ["C:\\Work\\Api", "c:/work/api", "/home/me"], expect: "" },
  { name: "a folder in it is named from there", fn: "strayFolder", args: ["/work/api/src/http", "/work/api", "/home/me"], expect: "src/http" },
  { name: "one outside it is named whole", fn: "strayFolder", args: ["/home/me/other", "/work/api", "/home/me"], expect: "~/other" },
  { name: "a space with no folder holds none", fn: "strayFolder", args: ["/work/api", "", "/home/me"], expect: "/work/api" },
  { name: "a session is called what the sidebar calls it, with no folder in its space's own", fn: "paneLine", args: at(), expect: said },
  { name: "by the setting, that is what it says it does", fn: "paneLine", args: at({}, { nameBy: "title" }), expect: { ...said, name: "Reading the limiter" } },
  { name: "a session elsewhere shows its folder", fn: "paneLine", args: at({ cwd: "/work/api/web" }), expect: { ...said, detail: "web" } },
  { name: "a name somebody gave the pane wins", fn: "paneLine", args: at({ name: "Mine" }), expect: { ...said, name: "Mine" } },
  {
    name: "two sessions in one tab are told apart by what they do",
    fn: "paneLine",
    args: at({}, { agents: [agent, { ...agent, address: "t2", pane: "p2" }] }),
    expect: { ...said, name: "Reading the limiter" },
  },
  { name: "a shell is its folder", fn: "paneLine", args: at({ program: shell }, { agents: [], spaces: [unnamed] }), expect: { ...said, agent: null, name: "/work/api" } },
  { name: "and in a named tab, the name with the folder", fn: "paneLine", args: at({ program: shell }, { agents: [] }), expect: { ...said, agent: null, detail: "/work/api" } },
  {
    name: "a program in a shell says its title",
    fn: "paneLine",
    args: at({ program: editor, title: "main.js" }, { agents: [], spaces: [unnamed] }),
    expect: { ...said, agent: null, name: "main.js", detail: "/work/api" },
  },
  {
    name: "a mod's pane is the mod, whose own row says the rest",
    fn: "paneLine",
    args: at({ terminal: null, mod: "better-changes", title: "Changes", cwd: null, program: null }, { agents: [] }),
    expect: { ...said, agent: null, name: "Changes" },
  },
  { name: "a pane of no known space still has its line", fn: "paneLine", args: at({ program: shell }, { agents: [], spaces: [] }), expect: { space: null, agent: null, name: "/work/api", detail: "" } },
];
