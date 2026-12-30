// What the session panel's timeline makes of a trial run's own session files, without focusing its terminal: the
// panel's reader for that program over those files, held by the tests' fake host.
//
//     node scripts/agent_trial/timeline.mjs <claude|codex|copilot|antigravity> <since, ISO> <folder the run was in>
//
// Only files changed after <since> that name the folder are read, so no other session's file is.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative, sep } from "node:path";

import { present } from "../../config/herdr-app/mods/session-panel/core/present.js";
import { programOf } from "../../config/herdr-app/mods/session-panel/flows/programs.js";
import { createStore } from "../../config/herdr-app/mods/session-panel/flows/store.js";
import { loadSession } from "../../config/herdr-app/mods/session-panel/flows/transcripts.js";
import { HOME, createFakeHost } from "../../tests/herdr_mods/session-panel/support/fake-host.js";

const ROOTS = {
  claude: ".claude/projects",
  codex: ".codex/sessions",
  copilot: ".copilot/session-state",
  antigravity: ".gemini/antigravity-cli/brain",
};

const [name, since, folder] = process.argv.slice(2);
const flat = (text) => text.replaceAll("\\\\", "/").replaceAll("\\", "/").toLowerCase();
const slug = folder.replaceAll(/[^A-Za-z0-9]/gu, "-");

function walk(at) {
  return readdirSync(at, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(at, entry.name)) : [join(at, entry.name)],
  );
}

// Claude Code names a session's folder after where it runs, so that one folder is all that has to be read.
const root = join(homedir(), ROOTS[name], name === "claude" ? slug : "");
const fresh = walk(root).filter((path) => statSync(path).mtimeMs >= Date.parse(since) && /\.(jsonl|json|yaml)$/u.test(path));
// The folder of a session: what names the trial's folder in one of its files is the run's, and its helpers' files with it.
const sessionOf = (path) => {
  const parts = relative(root, path).split(sep);
  if (name === "claude") return parts[0].replace(/\.jsonl$/u, "");
  return name === "codex" ? path : parts[0];
};
const named = new Set(
  fresh.filter((path) => flat(readFileSync(path, "utf8")).includes(flat(folder))).map((path) => sessionOf(path)),
);
const mine = fresh.filter((path) => sessionOf(path) !== "" && named.has(sessionOf(path)));
const at = (path) => `${HOME}/${relative(homedir(), path).split(sep).join("/")}`;
const files = Object.fromEntries(mine.map((path) => [at(path), readFileSync(path, "utf8")]));

const main = {
  claude: (path) => path.endsWith(".jsonl") && !path.includes(`${sep}subagents${sep}`),
  codex: (path) => readFileSync(path, "utf8").split("\n")[0].includes('"parent_thread_id"') === false,
  copilot: (path) => path.endsWith("events.jsonl"),
  antigravity: (path) => path.endsWith(`logs${sep}transcript.jsonl`),
}[name];

const program = programOf(name);
for (const path of mine.filter((each) => main(each))) {
  const { host } = createFakeHost({ files });
  const state = await loadSession(host, createStore(), at(path), program.reader);
  await program.reader.agents?.read(host, createStore(), state, at(path), 0);
  const shown = present(state, 0, HOME);
  console.log(`== ${relative(root, path)}`);
  console.log(`title=${String(shown.title).slice(0, 80)} | prompts=${shown.prompts} | usd=${shown.usd}`);
  console.log(`tokens=${JSON.stringify(shown.tokens)} totals=${JSON.stringify(shown.totals)}`);
  for (const turn of shown.turns) {
    console.log(`turn seconds=${turn.seconds} agent_tokens=${JSON.stringify(turn.agent_tokens)}`);
    console.log(`  reply=${String(turn.reply).slice(-160).replaceAll("\n", " ")}`);
    for (const call of turn.calls) console.log(`  ${JSON.stringify(call).slice(0, 260)}`);
    console.log(`  files=${JSON.stringify(turn.files).slice(0, 200)}`);
  }
}
