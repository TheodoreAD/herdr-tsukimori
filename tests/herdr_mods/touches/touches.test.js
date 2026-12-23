// Each mod says in its `touches.json` what its code reaches, and the guide says it in words. This holds the first to
// the code and the second to the first. How the code is read, and what that cannot see, is in support/touches.js.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { refusedIn, sourcesOf, touchesOf } from "../support/touches.js";

const ROOT = new URL("../../../", import.meta.url);
const MODS = fileURLToPath(new URL("config/herdr-app/mods/", ROOT));
const DOCS = readFileSync(new URL("skills/herdr-tsukimori/references/what-each-mod-touches.md", ROOT), "utf8");
/** Started for the listing of processes and for very large files; the docs call them the system's own shell. */
const SHELL = new Set(["powershell.exe", "sh", "stat"]);

/** @param {string} mod @returns {string} what the guide says that it touches */
function documented(mod) {
  const [, section = ""] = DOCS.split(`\n## ${mod}\n`);
  return section.split(/\n##+ /u)[0] ?? "";
}

for (const mod of readdirSync(MODS)) {
  const files = sourcesOf(`${MODS}/${mod}`);
  const { sends, computed, types, ...declared } = JSON.parse(readFileSync(`${MODS}/${mod}/touches.json`, "utf8"));

  test(`${mod} declares what its code touches, no less and no more`, () => {
    assert.deepEqual({ ...declared, computed: Object.keys(computed), types: types !== "nothing" }, touchesOf(files));
    for (const words of [sends, types]) assert.ok(typeof words === "string" && words !== "");
    for (const [file, why] of Object.entries(computed)) assert.ok(typeof why === "string" && why !== "", `${file}: say what it starts`);
  });

  test(`${mod} uses no network call and makes no code while it runs`, () => {
    assert.deepEqual(refusedIn(files), []);
  });

  test(`${mod}: the docs name every program and folder it declares`, () => {
    const text = documented(mod);
    assert.notEqual(text, "", "it has no section");
    for (const program of declared.programs) {
      assert.ok(SHELL.has(program) ? text.includes("system's own shell") : text.includes(`\`${program}`), `the docs do not name ${program}`);
    }
    // An empty one is a path the user or a program gave, with `~` put in full.
    for (const path of declared.home.filter(Boolean)) assert.ok(text.includes(`~/${path.split("/")[0]}`), `the docs do not name ~/${path}`);
    if (declared.clipboard) assert.ok(text.includes("clipboard"), "the docs do not name the clipboard");
    if (declared.storage) assert.ok(text.includes("local storage"), "the docs do not name the local storage");
  });
}

// Node allows these anywhere and Herdr refuses them outside `~/.config/herdr-app`, so no test of a flow can notice:
// herdr-sessions made its folder in `~/.local/state` this way, which worked only where the folder was already there.
test("only a mod that keeps its files in Herdr's own folder makes, writes or deletes with the engine's file functions", () => {
  const changes = ["mkdir", "rmdir", "unlink", "writeFile"].map((name) => `fs.${name}`);
  const mods = readdirSync(MODS).filter((mod) => touchesOf(sourcesOf(`${MODS}/${mod}`)).calls.some((/** @type {string} */ call) => changes.includes(call)));
  assert.deepEqual(mods, ["session-panel"], "write with herdr's writeTextFile, which makes the folders that are missing");
});

test("a program, a folder, a key and a call that nobody declared are all seen", () => {
  const before = touchesOf({ "host.js": 'import { exec } from "herdr";' });
  const after = touchesOf({
    "host.js": 'import {\n  exec,\n  writeTextFile as write,\n} from "herdr";\nimport { rm } from "fs/promises";',
    "flows/a.js": 'const SECRET_KEY = "other.key";\nawait host.run("curl", ["x"]);\nawait host.exec(tool, []);\nread(`${host.home}/.ssh/${name}`);\nhc(["send", terminal, "rm"]);',
    "views/b.js": "cx.write_to_clipboard(text);",
  });

  assert.deepEqual(before, { calls: ["exec"], programs: [], computed: [], home: [], keys: [], types: false, clipboard: false, storage: false });
  assert.deepEqual(after, {
    calls: ["exec", "fs.rm", "writeTextFile"],
    programs: ["curl"],
    computed: ["flows/a.js"],
    home: [".ssh"],
    keys: ["other.key"],
    types: true,
    clipboard: true,
    storage: false,
  });
});

test("what a comment says is not what the code does", () => {
  const { programs } = touchesOf({ "a.js": '// run("curl", [])\n/* run("wget", []) */\nx(); // run("nc", [])' });
  assert.deepEqual(programs, []);
});

test("a network call and code made while it runs are refused", () => {
  assert.deepEqual(refusedIn({ "a.js": 'await fetch("https://x");\nnew Function("return 1")();\nawait import(name);' }), [
    "a.js: fetch(",
    "a.js: Function(",
    "a.js: import(",
  ]);
});
