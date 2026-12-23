# The Herdr mods and layout

[Herdr](https://herdr.dev/) runs terminals and coding agents that keep running when its window
closes. This repository holds seven mods for its desktop app, two colour themes, and a layout called
Estro that uses them. This page says what each mod does and touches, how to install one and remove
it again, and then how each works.

Everything Herdr reads is plain files in `~/.config/herdr-app/`, on Windows too, and it redraws
itself within about a second of any change. The mods are for **Herdr desktop** (`herdr-app`), not
for the older terminal app (`herdr`), whose extensions are plugins of another kind.

## The mods, and what each one touches

A mod is trusted code: Herdr does not limit what it runs or reads. This is what these do, as their
code stands. None of them has a server or counts how it is used.

Each mod's folder has a `touches.json` with the same as an exact list: the programs its code starts,
the folders under your home directory it names, the calls that reach out of it. A test fails when
the code and that file differ, when this page leaves out a program or a folder of it, and when a mod
uses a network call. The test reads the code as text, so it catches what was added and not said, and
not what somebody set out to hide.

### session-panel

A timeline of the session in the focused terminal, of Claude Code, Codex, Copilot or Antigravity:
each prompt with its reply, commands, edits, subagents, cost and time.
[How it works](#session-panel-1). The same mod is the [status bar](#status-bar) across the bottom of
a layout.

- **Runs**: `hc file read`; `git` to read status and history; `node --version`, `rustc --version` or
  `go version` where the project has their file; and the system's own shell (Windows PowerShell 5.1,
  or `sh`) to list processes and read very large files.
- **Reads**: Claude Code's session records and transcripts under `~/.claude/`, Codex's sessions,
  prompt history and session names under `~/.codex/`, Copilot's sessions under
  `~/.copilot/session-state/`, and Antigravity's logs, prompt history and conversations under
  `~/.gemini/antigravity-cli/`, so everything you and the agents wrote; `~/.cache/claude-status/`;
  the project's `.venv/pyvenv.cfg`; the process list, of whose command lines it keeps only the id
  after `claude attach`. The status bar reads no session through: only the session records,
  `~/.cache/claude-status/`, the last lines of the focused session of another program, git's answer,
  and from Herdr's shared state what herdr-sessions and the sidebar publish (each agent's model, the
  open questions, the agents' order). For the other programs' limits it reads the last lines of
  Codex's newest session files, of which it keeps only the row with the limits, and
  `copilot-user-cache.json` in Copilot's cache folder (`~/AppData/Local/copilot/` on Windows,
  `~/Library/Caches/copilot/` on macOS, `~/.cache/copilot/` on Linux). It runs `git`, the
  toolchains' version commands, the process listing, `hc file read` and `agy usage --json`.
- **Writes**: `~/.config/herdr-app/data/session-panel/`, which holds text of your sessions, and the
  clipboard when you press a copy button.
- **Sends**: nothing itself. Where Antigravity is installed, the status bar starts
  `agy usage --json`, which asks Google for your limits, as you: every 15 minutes while an
  Antigravity runs in Herdr, else once a day. It costs no tokens and leaves a small log file under
  `~/.gemini/antigravity-cli/log/` each time. `"askAntigravity": false` in the block's `props` turns
  it off.

### plans-panel

The open plans of the repo you are in, as the
[`plan-conveyor`](https://github.com/TheodoreAD/agent-skills) skill keeps them, with their open
questions. It needs that skill and a Python. [How it works](#plans-panel-1).

- **Runs**: the skill's `plans.py`, with your Python; `git` to read the history and old versions of
  plans; and, when you press **Start** on a plan, `hc send`, which types one line into an agent.
- **Reads**: the plan files the skill lists, in the repo and in its plans store.
- **Writes**: nothing.
- **Sends**: nothing.

### herdr-sessions

Saves every space, tab and agent session (Claude Code, Codex, Copilot, Antigravity), brings them
back after a reboot, and names tabs after what their session is doing.
[How it works](#getting-spaces-and-agent-sessions-back-after-a-reboot).

- **Runs**: `hc` and `herdr-app do`; the system's own shell to list processes, read very large files
  and delete the oldest of its own snapshots; `claude -p` to name a tab, or the command you set
  instead; and, in the panes it restores, `claude --resume <id>`, `claude attach <id>`,
  `codex resume <id>`, `copilot --resume=<id>` or `agy --conversation <id>`.
- **Reads**: Herdr's own layout and terminals, Claude Code's session records, transcripts and the
  records of a session's subagents under `~/.claude/`, `~/.cache/claude-status/` for each session's
  model and effort, while a terminal runs one of them, which session it has from the files of Codex
  (`~/.codex/`), Copilot (`~/.copilot/session-state/`) or Antigravity
  (`~/.gemini/antigravity-cli/`), the questions agents put on your list
  (`~/.local/state/parallel-agents-taudelta/questions/`), the end of a session's transcript once
  each time it finishes, for a question to you, and, only with a naming command of your own, the
  screens of other agents.
- **Writes**: `~/.local/state/herdr-sessions/`, whether naming is off in its own local storage, the
  names of tabs, the spaces it restores, and in Herdr's shared state
  (`~/.config/herdr-app/shared.json`) each agent's model and effort, for the
  [forest spirits](#agent-states-as-forest-spirits), and what each running subagent was asked to do
  in a few words and the questions that wait for you, those at the end of a reply included, for the
  [sidebar](#tsukimori-sidebar-1).
- **Sends**: **the latest prompts and replies of a session go to the model that names its tab**,
  through your own `claude` and on your plan. That is on from the start. Turn it off with **Turn
  session auto-naming on or off** in the command palette.

### tsukimori-sidebar

Spaces with their branch, pull request and worktrees, agents, and projects, in the sidebar, under a
row that switches between three views. [How it works](#tsukimori-sidebar-1).

- **Runs**: `git`, to read only; `gh pr list` about once a minute for each checkout, unless
  `pullRequests` is `false`; `hc machine ls`, and `rm` and `add` when you press Connect.
- **Reads**: its own `mod.json`, and watches the git folders of the open spaces for changes.
- **Writes**: Herdr's shared state and its own local storage; the clipboard when you press copy.
- **Sends**: what `gh` asks github.com, as you.

### tsukimori-toolbar

The bar above the terminal: new tab, a search field, buttons for the right-hand panels, a menu for
what does not fit. [How it works](#tsukimori-toolbar-1).

- **Runs**: only Herdr's own commands.
- **Reads**: its own `mod.json`, the title in the `mod.json` of a panel whose button has no label,
  and whether a file the layout ties a button to is there.
- **Writes**: Herdr's shared state and its own local storage.
- **Sends**: nothing.

### tsukimori-forest

A small pixel-art forest for the foot of the sidebar, and the font that draws agent states as
creatures. [How it works](#tsukimori-forest-1).

- **Runs, reads and sends**: nothing.
- **Writes**: one value in Herdr's shared state, when you shake the seed spirit.

### tsukimori-clearing

A moonlit clearing in the place of the sidebar and the terminals, with a creature for every agent
and its subagents, and a festival of all the creatures. [How it works](#tsukimori-clearing-1).

- **Runs**: only Herdr's own commands, to show and hide it and to select what you click.
- **Reads**: Herdr's spaces, agents and terminals, and what herdr-sessions says of them.
- **Writes**: two values in Herdr's shared state: which scene shows, and whether the sidebar was
  open.
- **Sends**: nothing.

## Install one mod

You need Herdr desktop, started once so that `~/.config/herdr-app/` exists, `git`, and
[uv](https://docs.astral.sh/uv/). Take a release, not a branch;
[every version](https://github.com/TheodoreAD/herdr-tsukimori/tags) has its tag:

```shell
git clone --branch v0.2.0 --depth 1 https://github.com/TheodoreAD/herdr-tsukimori
cd herdr-tsukimori
uv run inv herdr.reload-mod --mod session-panel
```

The first `uv run` downloads this repository's development tools into the clone's own `.venv`. The
task then copies the mod to `~/.config/herdr-app/mods/session-panel/` and prints two lines: `check:`
should say `check passed`, and `errors:` lists what the open Herdr window complains about, `[]` when
nothing. Run it again after taking a newer release: it copies the new files over the old ones.

**Without uv**, copy the folder `config/herdr-app/mods/<name>/` of the clone to
`~/.config/herdr-app/mods/<name>/`. That is all the task does, except for `tsukimori-sidebar` and
`tsukimori-clearing`, which also need `config/herdr-app/shared/creature.js` copied to
`~/.config/herdr-app/mods/<name>/views/creature.js`.

**Install `tsukimori-forest` with `tsukimori-sidebar` or `tsukimori-clearing`.** They draw agents
and subagents with the forest's font, and show missing letters without it. Restart Herdr once after
installing it, because Herdr loads a font only when it starts.

### Put it on screen

- **session-panel** and **plans-panel** work in any layout: run **Session timeline** or **Plans of
  this space** from the command palette. The status bar needs a block, 28 px high:
  `"content": { "mod": "session-panel", "props": { "view": "status" } }`.
- **The other five need a place in a layout**, and do nothing until they have one: herdr-sessions
  saves only while it is on screen. Herdr replaces its own layouts at every start, so make a copy
  and edit that, with **Duplicate layout** in the command palette or:

  ```shell
  herdr-app do layout.clone '{"name":"main","as":"my-layout"}'
  ```

  Then add a block to the `children` of a row or column in
  `~/.config/herdr-app/layouts/my-layout.json`. For herdr-sessions, in the row at the bottom:

  ```json
  {
    "id": "sessions",
    "type": "block",
    "content": { "mod": "herdr-sessions" },
    "size": { "px": 180 }
  }
  ```

  For the sidebar, the forest, the toolbar and the clearing, `config/herdr-app/layouts/estro.json`
  in the clone has a working block of each to copy, with the toolbar's list of buttons. The clearing
  has two: `clearing-gate`, which hears its commands and takes no room, and `clearing`, the hidden
  scene beside `main`. Herdr's own manual, `~/.config/herdr-app/AGENTS.md`, describes the layout
  file; `herdr-app status` shows any error in it.

### Remove it again

1. Take its block out of your layout, or switch to another layout.
2. Delete `~/.config/herdr-app/mods/<name>/`.
3. Delete what it kept, if you want that gone too: `~/.config/herdr-app/data/session-panel/` for
   session-panel; `~/.local/state/herdr-sessions/` and `~/.config/herdr-app/herdr-sessions.json` for
   herdr-sessions. The others leave a few small values in Herdr's own state, which do no harm.

## The whole Estro layout

Estro is [munza/herdr-mods](https://github.com/munza/herdr-mods)'s layout, changed: the sidebar on
the left with the forest at its foot, the session in the middle, a panel on the right with Files,
Changes, PRs, Issues, Plans and Session, and the [status bar](#status-bar) with herdr-sessions at
its right end. It is `config/herdr-app/layouts/estro.json`, and it also names mods of other authors
(better-changes, better-files, branch-pr, issues), which are not in this repository.

[power-user-linux-setup](https://github.com/TheodoreAD/power-user-linux-setup) installs all of it
with `inv herdr.install-mods`: the layout, these mods and themes, and the other authors' mods at
commits it has reviewed. Its
[Herdr page](https://github.com/TheodoreAD/power-user-linux-setup/blob/master/docs/herdr.md) has the
steps and what each review found.

## Useful commands

- **`herdr-app status`**: errors and current state; run it after every change to a file.
- **`herdr-app check <mod folder>`**: loads a mod once and says what is wrong. On Windows,
  `herdr-app` is a GUI program: called bare from PowerShell it prints nothing and sets no exit code,
  even for a broken mod. `inv herdr.reload-mod` shows its answer, and so does
  `Start-Process herdr-app -ArgumentList 'check', '<folder>' -Wait -NoNewWindow -PassThru`.
- **`herdr-app commands`** and **`herdr-app do <cmd> <json>`**: list and run app commands.
- **`Ctrl+Alt+Shift+Esc`** in the app: emergency reset. It sets the shown layout and `keys.json`
  aside and restores the default layout.

## Settings the mods are drawn for

`config/herdr-app/settings.json` holds the Herdr settings these mods were made and looked at with.
Nothing here installs it: set what you want in Herdr's Settings.

- **`"font": "CaskaydiaCove Nerd Font Mono"`, `"font_weight": 300`**: Cascadia with Nerd Font icons,
  from [nerdfonts.com](https://www.nerdfonts.com/). Without it the session panel uses its own icons.
- **`"minimum_contrast": 1`**: leaves the colours of programs as they are. Raise it to `1.6` if some
  program is unreadable on the theme.
- **`"telemetry": false`**: Herdr itself otherwise sends anonymous daily usage counts. Settings →
  Privacy shows each report.

## Windows notes

- **Ctrl+Alt is AltGr** on Windows, so avoid Ctrl+Alt key bindings if you type characters with
  AltGr.
- **Herdr's background server keeps its PATH.** Restarting the window doesn't restart
  `herdr-core.exe serve`, so new terminals still get the PATH from when it started, and so do the
  programs a mod runs. For a new PATH entry: quit Herdr, end `herdr-core.exe` in Task Manager (this
  ends every running terminal and agent), start Herdr again.
- **A restart can delete every space** (herdr-core 0.1.22, seen 2026-11-28; on 2026-11-30 the same
  version kept every space, with the same terminal addresses, across a Start-menu restart, so it
  doesn't happen every time). A terminal with `keep` should come back after a reboot as a shell in
  its last folder. But Windows shutdown ends the shells so that the core records them as normal
  exits (`exited`, exit code 1, in `%LOCALAPPDATA%\herdr-core\default\terminals.json`) rather than
  as lost. A normal exit closes the pane, an empty tab closes, and so does its space. The mods
  aren't involved: the exits are in the core's own records, all within seconds of the shutdown
  starting. herdr-sessions brings them back. `hc server stop` before a restart, from a terminal
  outside Herdr, may also keep them ("parks kept terminals; next core start gives them shells",
  `hc --help`); not tested across a real reboot.

## Getting spaces and agent sessions back after a reboot

After a reboot most agents are gone even where the space survived, and on Windows the spaces can go
too (above). Herdr itself goes on only with a program that told it how, in a terminal that is still
there: of these four, Copilot was seen to come back that way. The **herdr-sessions** mod
(`config/herdr-app/mods/herdr-sessions/`) keeps a copy:

- **Every 2 minutes** while the window is open, it records every space, tab and split, and the agent
  session running in each pane, in `~/.local/state/herdr-sessions/snapshots/` (the `state_dir`
  setting changes the folder; `$XDG_STATE_HOME` is not read, because a mod gets no environment
  variables). It writes only when something changed, and never an empty layout. The status bar shows
  **sessions saved HH:MM**, or the error.
- **Restore sessions** in the command palette (or a click on that label) shows what the newest
  snapshot from before this boot had, and **Restore** rebuilds it. An agent's pane comes back with
  its session (`claude --resume <id>`, `codex resume <id>`, `copilot --resume=<id>`,
  `agy --conversation <id>`) inside the pane's usual shell, in the session's folder, so the pane
  stays a shell after the agent exits. A space that survived keeps its panes: where a pane's
  terminal held a session and is now an idle shell, Restore types that command into it, so the
  splits keep their sizes. A pane where an agent is already running, or that reports itself busy, is
  left alone, and so is a session still running anywhere. A tab that showed a background session
  (`claude attach <id>`) is attached again when that session runs, and else goes on with it itself.
  Recreated splits come back in the same order and direction, not at their saved sizes. **Save
  sessions now** saves at once. What the last Restore did stands in `last-restore.txt`, beside the
  snapshots' folder.
- **After a boot**, the first time the window opens, it opens the same Restore dialog by itself if
  there is anything to restore. It asks once per boot: Cancel, and it won't ask again until the next
  one (the palette command still works).

**List saved sessions** in the palette shows the snapshots and which are from before this boot.

The work is done in JavaScript: `core/` holds the pure functions, `flows/` the commands, and
`host.js` is the only file that talks to Herdr. The mod needs no Python and no `uv`, and has no
terminal command: **Restore sessions** shows its plan before it does anything.

A pane's Claude Code session comes from Claude Code's own record of each running session
(`~/.claude/sessions/<pid>.json`), matched to the pane through the process tree. For the other three
Herdr says which program a terminal runs, and that program's files say the session: Copilot's and
Antigravity's name the process. **Codex's do not**, so a Codex terminal is given the session of its
folder that was used last. Two Codex terminals in one folder both come back, possibly each in the
other's place. The layout comes from herdr-core's API (`doc.get` and `terminal.list`), reached by
running `hc connect --json` in a shell that pipes the requests in, because a mod cannot give a
program standard input. On Windows that shell is Windows PowerShell 5.1 (`powershell.exe`, in every
Windows 11); elsewhere `sh`.

**Settings** are optional, in `~/.config/herdr-app/herdr-sessions.json`, beside Herdr's own
`settings.json`:

```json
{
  "model": "haiku",
  "namer_command": "ollama run small",
  "state_dir": "/home/me/.local/state/herdr-sessions"
}
```

`model` is what `claude -p` is asked for, `namer_command` replaces `claude -p` for every session
(below), and `state_dir` moves the snapshots and the namer's memory. A setting that cannot be used
is shown in the status bar and nothing runs until it is fixed.

## Tabs named after what their session is doing

Claude Code titles a session once, from its first prompt. The herdr-sessions mod renames a tab when
its session has moved on. A turn counts when something was really asked or done, not a short "yes"
that ran nothing; a session is named again once two such turns have passed, or one and twenty
minutes, at most three tabs a run. The model sees the turns back to the last few that counted and
keeps the current name when it still fits. It is on unless you run **Turn session auto-naming on or
off** from the palette; **Name sessions now** names them all at once.

- **A name you typed is left alone**, and so is a session you named with `/rename`. Rename a tab to
  nothing to hand it back.
- **It spends from your plan.** A call is one or two thousand tokens of Haiku, well under a tenth of
  a cent at list prices, run as `claude -p` with no tools, settings or saved session.
- **Other agents** are read off their terminal's screen, and only named when `namer_command` in
  `herdr-sessions.json` says which model may see it: a command that takes the question as its **last
  argument** and prints the name. It then names every session, so a local model works too. The
  question is cut to 12,000 characters, which is below a Windows command line.

## Session panel

The **Session** button in the Estro tab bar opens a panel in the right-hand stack that follows the
focused terminal. It shows the terminal's Claude Code, Codex, Copilot or Antigravity session as a
timeline, one card per prompt, newest first and the newest open.

**Every number in these lines has one colour**, its unit or sign fainter, and token counts are whole
(`2M`, `45k`); hover for the decimals. Colour is left to the glyphs, the model's name, git and the
green dollar sign. The glyphs that stand for time share one muted blue.

**The header** has the session's title, then a row of what the session did: wall clock time and
agent time (the part spent waiting on the model, with a spark for its glyph), its cost, prompts,
subagents, commands, files changed and tool calls, and the tokens in and out, then how many were
stored, new and cached. A panel too narrow for one row breaks it before the tokens.

**How the session stands and how much is left are the [status bar](#status-bar)'s.** In a layout
without the bar the header shows them too: the branch with what is unpushed and uncommitted, the
toolchains, the model and effort, the context, the prompt cache and the limits. The block's `header`
prop, `"short"` or `"whole"`, decides it either way.

Claude Code tells the limits, the exact cost and the context's share only to a status line, so they
show once a status line script of yours saves its input to
`~/.cache/claude-status/<session id>.json`.

**Tokens read come three ways.** _Stored_ was read and saved to the prompt cache for later calls, at
1.25 times the input price for five minutes or twice for an hour. _New_ is read at the input price
and not saved. _Cached_ was read back from the cache, at a small fraction of the input price: every
call sends the whole conversation again, so it grows with the number of calls and dwarfs the rest.
**The up arrow is therefore stored and new together**, in the header, on a turn and on a subagent:
what the model was sent that the cache did not hold, which can be weighed against the down arrow,
what it wrote. When the cache lapses the conversation is stored again, and counts again.

**The glyphs are drawn with CaskaydiaCove Nerd Font**, from
[nerdfonts.com](https://www.nerdfonts.com/). Without it the panel uses its own icons and short
words, and the code font.

**Between turns is a turn's heading**: its creature, when it began (the time today, `MM/DD HH:MM`
before that, the year too when it isn't this one; hover for the exact moment), its cost, how long it
took, its subagents, commands, files with lines added and removed, failed calls, tokens in and out,
and a moon with how long nothing happened before it.

**A card** holds the prompt and, when open, the reply under it (a long one cut short until you ask
for the rest), marked with an arrow, with the earlier replies folded below. The **activity ribbon**
has a band of its own under a line across the card: one segment for each run of tool calls of one
kind (yellow commands, green edits, blue lookups, purple subagents, red failures), wider for longer
runs; click a segment to open that call.

**A status line repeats what the header and the status bar show.** Herdr sets `HC_TERMINAL_ID` in
its terminals, so a status line script can print nothing when it finds that.

**A turn's creature** is chosen by what the turn cost at the API's list prices: a sprout under
$0.25, a mushroom from there, a butterfly from $0.75, a moth from $1.25, a squirrel from $2, a hare
from $2.75, a fox from $3.75, a badger from $5, a boar from $8, a lynx from $12, a bear from $18
and, from $30, a stag spirit with light in its antlers. The cost is beside the time, and hovering
the creature says how many tokens were read and how much of that from the cache. A subscription is
not billed this way, and Anthropic does not publish how tokens count against the 5 hour and weekly
limits; list price is the closest measure of one turn's share, since it weighs output, cache writes,
cache reads and the model as they cost.

**Under the ribbon an open card** is a tree: Subagents, Commands, Files (grouped by folder),
Explored (reads, searches, web) and Other. The lists start open; a long one shows its first and last
rows (six for files), and `⋯ N more` shows the rest. Every row opens. A file shows the lines each
edit changed, and its segments how large the change is, on one scale that fills at 1,000 lines,
green for added and red for removed. The two arrows in the header open or close every turn, and the
palette also has **open the latest command and edit**, **open the latest subagent** and **the latest
command's output in a window** (bind `session-panel.latest`, `.subagent` or `.output` in `keys.json`
for a key).

**In Explored, a path is set off as code on its own ground**, and a search as its pattern and where
it looked. Regular expressions and globs are coloured by their parts, there and in commands: the
pattern of `rg`, `grep`, `sed` and `Select-String`, and what follows `-match`, `-replace` or
`-split`.

**A command is drawn as its steps**, one chip a line, with the `|`, `&&` or `||` that joins it in
the margin (hover it for what it means). Blocks and `case` arms are indented, and redirects stand on
their own ground. A here-string, a heredoc or a program given to `python -c` or `bash -lc` is a
block under the step that takes it, highlighted as Python, PowerShell or Bash; a commit message is
shown as prose. A block shows its first six lines and `⋯ N more lines` opens all of it in place, as
`⋯ N more steps` does for a long chain. A row that runs a script says so with a `py`, `ps` or `sh`
tag. Under the steps is the start of the output, with buttons to copy either and to open the whole
in a window.

**A subagent opens** to its kind, model, time and tokens, what it was asked (`⋯ N more lines` shows
all of a long request), every call it made (each opening like the session's own) and the report it
came back with. It reads as running until its own transcript says it has ended, not merely been
launched.

"In" is everything the model read, most of it usually from the cache. The counts are what the API
reported to Claude Code, so a call it does not record, such as writing a compaction summary, is
missing. The panel draws the newest 15 prompts; the row at the bottom shows 15 more.

**Session timeline** in the command palette opens the panel as a dialog, which works in any layout.

**Copilot's sessions look the same**, with these differences:

- The cost is Copilot's own count of its credits, at a cent each, not a list price.
- The context's share is of the most tokens a prompt may have, which Copilot writes down itself.
- An edit of several files is a row for each file. A command that ended with an error counts as
  failed, though Copilot calls every command it could start a success.
- What Copilot tells itself, to go on alone or to start a subagent, is not shown as a prompt of
  yours.
- `/new` and `/resume` change the session within one program, and the panel follows within 15
  seconds.

**And so do Codex's**, with these:

- **Which session a terminal has is worked out, not known**: Codex writes down no process. It is the
  session of the terminal's folder that had the last prompt. Two Codex in one folder both show that
  one, and a session you resume shows once you have prompted it.
- The cost is at OpenAI's list prices, as Claude's is at Anthropic's. A model whose price the panel
  does not know adds nothing.
- Codex writes a command down when it has ended, so one that still runs is not shown yet.
- A subagent's label is the first line of its prompt, since Codex gives it only a name.

**And Antigravity's**, with these:

- The cost is at Google's list prices for the Gemini API.
- It does not say how large a model's context is, so the context has its tokens and no share.
- Its subagents are not shown: no conversation with one was there to learn from.

A session nobody named is called by its first prompt.

It needs no hook, nothing installed in Claude Code, and **no Python and no `uv`**: the mod reads
`~/.claude/projects/<folder>/<session>.jsonl` itself, in JavaScript, and finds the terminal's
session the way `herdr-sessions` does (both mods share that code). Copilot's file is
`~/.copilot/session-state/<session>/events.jsonl`, and a file beside it names the process that has
the session open. It keeps its parse in memory and in Herdr's own data folder
(`data/session-panel/`), written at most every 15 seconds, so a refresh, or a restart, reads only
what was added; a transcript is read in pieces of at most a megabyte, whatever its size. It reads
again no sooner than every five seconds, later (up to half a minute) while nothing changes, and not
at all while the panel is hidden. A call's full command and output are read from the transcript only
when its row is opened. There is no terminal command for the panel.

A terminal on another machine is not supported yet.

## Status bar

The bar across the bottom of the Estro layout is the session panel mod's `status` view. It says how
the focused session stands and how much is left; what the session did is in the
[Session panel](#session-panel-1).

- **On the left, the focused session**: the branch with what is unpushed and uncommitted, the
  version of each toolchain the project uses (Python from its `.venv`; Node, Rust and Go when it has
  their project file), the model and effort, the context's tokens with a pie of the window filled,
  and how long the prompt cache lasts. A terminal without an agent shows the branch and toolchains
  of its folder and nothing about a model. A terminal on another machine shows the machine's name
  and what Herdr itself says of the branch.
- **On the right, the account.** **3 need you** counts the agents that are blocked and the sessions
  that wait for an answer, each session once; a click goes to the next one, round the list, in the
  order the sidebar shows. Nobody waiting, nothing is drawn. A question whose session has ended has
  nowhere to go and is not counted; the sidebar lists those.
- **Then the limits**, a program at a time, its logo first: Claude Code, Codex, Copilot and
  Antigravity, each where it has said something. For each limit there is an hourglass (a limit of
  hours) or a calendar (of days, a week or a month), a battery of what is left and the time until it
  resets. Hover one for all of it in words, and how long ago the program said it. One that is nearly
  used up turns red.

**How fresh a limit is depends on the program.** Claude Code's is the newest any session saved.
Codex writes its own down after every reply, so it is as old as your last Codex reply. Copilot's is
from the last time Copilot asked for it, which is mostly when it starts; of its quotas you see the
one that runs out first, without the editor's completions. Antigravity's is asked for by the bar
(see [what it sends](#session-panel)). A limit that has reset since is not shown until the program
says something new.

**It reads no transcript.** What it says of another program's session comes from the last lines of
its file, and of a Claude Code session from what a status line script saved
(`~/.cache/claude-status/<session id>.json`, see [Session panel](#session-panel-1)). Without that it
shows git's answer for the folder, and the model and effort herdr-sessions publishes. A change of
focus shows at once what was last known for that terminal. It reads again no sooner than every five
seconds, later (up to half a minute) while nothing changes, and not at all while the window is
hidden; git and the process listing are shared with the panel.

**In a narrow bar** parts go in this order: the reset times of the programs other than the one in
the focused terminal, the toolchains, the cache, that program's reset times, the effort, the other
programs' limits, the changes beside the branch, the context, the model, the limits, and last of all
who needs you. Without a program that has limits in front, Claude Code's count as that one. A long
branch name is cut short.

## Plans panel

The **Plans** button in the Estro tab bar opens a panel (`config/herdr-app/mods/plans-panel/`) with
the open plans of the repo you are in. **It follows the space, not the session**: the folder is the
live one of the space's first terminal, so another tab or another agent of the space changes
nothing. **Plans of this space** in the command palette opens it as a dialog, which works in any
layout.

It lists the plans of that repo and of the plans store: what is in progress, planned or blocked
first, then the eight most recently updated ideas, each with when it was created (its file name's
date), when it was last updated and its open questions. Under them are the eight plans finished
last, retired ones included. Times of day come from git, the first and last commit of the plan's
file, and show only where they fall on the plan's own dates: a plan written before it was committed
here shows its date alone.

- **Click a plan** that has open questions to read them.
- **The dot** of an in-progress plan is solid green when no question is open, so it is ready to be
  worked on, and a hollow amber ring while it waits for your answers.
- **Start** types one line into the focused agent, else the agent of this space selected last,
  unless that agent is working or blocked. The line sends it to the skill's `clarify` guide, so the
  agent asks you the plan's open questions one at a time and records each answer.

It asks plan-conveyor's own `plans.py`, with `python3` (`python`, then `py -3`, on Windows). Without
the skill the button is not in the toolbar, which says once what would bring it back; without a
Python the panel says so. It reads every twenty seconds, later (up to two minutes) while nothing
changes, and not at all while it is hidden. A space on another machine is not supported yet.

## Projects in the sidebar

Projects group the spaces in the sidebar's **Spaces** and **Recent** views, with a header per
project and its spaces and agents under it. **New project…** in the menu of a space's **Move to…**
arrow opens a name field at the top of the list, switching to **Spaces** first if another view is on
show: Enter saves, Escape leaves it, and the space moves into what was made. A new project stands at
the end of this computer's spaces; click a header to fold it. Under the pointer a header has a
**pencil**, which turns it into a name field, and a **bin**, which asks in place and removes at a
second click within 3 seconds. Removing a project closes nothing: its spaces go back to Main.
**Main** holds every space that has no other project and has neither. With no project of your own,
the list has no headers.

A space moves into a project by a drag or by the menu of its row:

- **Drag** it (the pointer has to move a few px, so a click is still a click). The dragged space and
  its worktrees are dimmed. Over another space, its worktrees or anything beneath them, a line
  across the list shows where it will land: before that group in its upper half, after it in the
  lower, in that group's project. Over a project's header, or its "Drag a space here" row, the
  header is outlined and the space joins the project. No line or outline means a release changes
  nothing, as does a release outside the list. In the **Recent** view there is no place to choose:
  over another project its header is outlined.
- **Move to…**, the arrow at the right end of a space's row under the pointer, opens a menu: **Move
  up** and **Move down** within its project (not in the **Recent** view), every project with a tick
  at its own, and **New project…**, which asks the name and moves the space in once it is saved. A
  worktree goes with its main space and has no arrow, nor has a space of another machine.

A space stays in its project across a reboot: the choice is kept by space and by folder, because
Restore recreates a lost space under a new id. A new space opened in that folder joins the same
project. This is part of the [Tsukimori sidebar](#tsukimori-sidebar-1), which reads the projects the
upstream mod kept once, so a machine that had some keeps them.

The tab bar of the Estro layout is the [Tsukimori toolbar](#tsukimori-toolbar-1), and has no tabs:
the sidebar already lists every tab of every space, so a strip above the terminal only repeated it.
Switch tabs from the sidebar. A space is named by its folder, whole, on a muted chip in the space's
colour. A project's header is a divider: its name between two lines, with no fill.

## Tsukimori toolbar

What the toolbar and the sidebar deliberately leave out of the upstream mods they replaced, and why,
is in [herdr-keep-cut-add.md](../contributing/herdr-keep-cut-add.md).

The bar above the terminal in the Estro layout (`config/herdr-app/mods/tsukimori-toolbar/`),
replacing Better Tabs. It draws, left to right: the **+** (Herdr's new-tab menu), the **Go to**
field and the **Commands** button in the empty middle, the panel buttons (Files, Changes, PRs,
Issues, Plans, Session), the **⋮**, and the window's own buttons where the layout has to draw them
(minimise, maximise or restore, close; Windows and Linux with no title bar). Those are as tall as
the bar and end at the window's edge, so a pointer thrown into the corner closes.

- **Go to a space, tab or agent** opens Herdr's picker (`mod.open picker`), as the search button of
  Herdr's own sidebar row does, and shows the keys bound to it (none when none are bound). It is 200
  to 420 px wide, centred in the room the buttons leave; in less it is a search icon, and where that
  does not fit either it goes. It never sends a button to the ⋮, and the rest of the middle drags
  the window.
- **Commands**, beside the field, opens Herdr's command palette (`app.palette`), which finds
  commands only, and shows the keys bound to it. It is there while the field beside it has 300 px,
  enough to say all of what it finds.
- **Panel buttons** show or hide their panel, and the one on show is selected: click it again to
  close the panel. **Hold a button and move** (400 ms and 12 px by default) to drag it: a line shows
  the gap it will land in, and the order is saved on release. A quicker press is a click. Drop it on
  the **⋮** to hide it.
- **The ⋮** lists what is hidden and what has no room on the bar. A click on a row does what the
  button does; the **pin** puts the button back, at the front of the bar. The arrow keys, Enter and
  Escape work in the menu. A button that has no room stays reachable from here, never lost.
- **Every button by keyboard.** The mod answers a command per button,
  `tsukimori-toolbar.button:<id>` (`button:files`, `button:session`, ...), and
  `tsukimori-toolbar.overflow` (opens the ⋮), `tsukimori-toolbar.next-panel` and
  `tsukimori-toolbar.previous-panel` (cycles the panels in the bar's order), and
  `tsukimori-toolbar.toggle-panel` (hides the panel, or brings back the last one). The last four are
  in the command palette. Bind keys to them in `keys.json`. Nothing here edits that file: once it is
  edited, Herdr treats the whole of it as yours and stops adding new default shortcuts.
- **Which panel each space had open is remembered**, by space and by folder, so it comes back after
  a reboot, when Restore recreates a space under a new id. A space seen for the first time has its
  panel closed. The memory is the layout's `rememberPanels` prop (`{ container, stack }`, or `false`
  to turn it off); it starts empty, nothing is carried over from Better Tabs.
- **The buttons are the layout's `buttons` prop**: `id`, `label`, `icon` (a bundled name, `file` or
  `changes`, or an svg path under the app folder), `tooltip`, `group` (a separator shows between
  groups), `when` and `action`: `panel` (`container`, `stack`, `target`) or `command` (`name`,
  `args`). An unusable definition is left out and logged by name. **A panel button with no `label`
  takes the title of the mod its panel shows**, from that mod's `mod.json`, so a panel is named in
  one place.
- **`when` says when a button shows**: `node`, a layout node that must be there and not hidden, and
  `file`, a file that must exist (`~/` is the home folder). A button whose file is missing is in the
  ⋮ neither; the file is looked for again every minute, and `hint`, what would bring the button
  back, is said once. The arrangement is saved in Herdr's shared state under
  `tsukimori-toolbar.arrangement`, as
  `{ "<layout>": { "order": ["<id>", ...], "hidden": ["<id>", ...] } }`: by button id, per layout,
  so a button added or removed later does not disturb it.

Two settings, in the mod's `mod.json` under `settings` (its schema is `mod.schema.json`; installing
the mod again puts back the file from the clone, so make the change there): `drag.delay` (how long a
press waits before it can drag; a number of ms or `"400ms"`, `"1s"`) and `menu.width` (px, default
240).

It runs only Herdr's own commands, reads what is listed above, and writes nothing but Herdr's shared
state and its own local storage. Its logic is in `core/` (pure, tested on Node, QuickJS and
QuickJS-ng) and `flows/` (tested against a fake host); `host.js` is the only file that imports
Herdr. What the tests cannot show is how it looks and feels: the width the bar estimates for a
button (about 7 px a character plus padding, a guess), the drag, the theme.

## Tsukimori sidebar

The lists on the left of the Estro layout (`config/herdr-app/mods/tsukimori-sidebar/`), replacing
Better Sidebar. A layout places one copy per block and its `view` prop says which part: `top` (the
sidebar's first row), `lists` (the list, in the view chosen), `spaces` or `agents` alone, `footer`,
and `pane`, the line over each pane. A `spaces` block is in the user's own order, or latest activity
first while **Recent** is chosen; an `agents` block is always as **Waiting** is.

- **The top row** takes the place of Herdr's brand row: the button that folds the sidebar to a rail
  and back (the widths Herdr's own sidebar mods share), and the list's three views, each a button
  with a glyph and a word: **Spaces** (your own order, the one dragging changes), **Recent** (latest
  activity first) and **Waiting** (agents by who needs you). The chosen one is lit, and each
  button's tooltip says its order. **Waiting** has a dot in the blocked colour while an agent is
  blocked or a session waits for an answer. Where the row is too narrow for every word, only the
  chosen view says its word; narrower still, the lists draw the views on a row of their own under
  it. On the rail the row is the fold button alone. On macOS, outside fullscreen, the window's own
  buttons cover the row's left 76 px, so at the default width only the chosen view has a word there,
  and on the mac rail the lists draw the fold button. A layout without the `top` view keeps the
  views on the lists' own row; the `lists` prop `tabs` (`true` or `false`) overrides which.

- **The line over a pane** looks like the sidebar's row for the same session: its spirit, asleep
  when it is idle; its space, on the space's colour; its name; how long it has been in that state;
  and its program's logo, whose tooltip names the model. The folder shows only when it is not the
  space's own. Two agents in one tab are called by what they do. A shell shows its program's picture
  and its folder, a mod's pane the mod's name. Under the pointer are the buttons that split, zoom
  and close the pane. A layout turns it on with
  `"header": { "content": { "mod": "tsukimori-sidebar", "props": { "view": "pane" } } }` on the
  block of the panes. The age comes from the lists, so it needs them in the same layout.

- **Spaces** and **Recent** list this computer's spaces. A space's name sits on a faint wash of its
  colour, with its branch (not `main`, `master` or a repeat of the name; "detached" for a detached
  HEAD), `↑n ↓m` from its upstream, and its PR. A worktree hangs under the open main space of its
  repository. Under each space come its tabs: a tab with an agent is that agent's row, any other tab
  a row of its own with its program's icon, a tab put away shows nothing. An agent another one
  started has its one row here, in the space it works in; only a sub-agent without a tab is drawn
  beneath its starter, and only those are indented. Pinned agents sit in a group above every space.
  **Spaces** is Herdr's order; **Recent** puts first where something last changed state, a main
  space and its worktrees moving together. A main space and its worktrees move by a drag or by the
  **Move to…** arrow on its row (see [Projects in the sidebar](#projects-in-the-sidebar)); Herdr's
  own order is moved to match, so the number keys pick what the list shows. The list scrolls the
  shown space into view when something else shows it, not after a click in the list.
- **A + on a space's row** under the pointer, left of the arrow, is **New session here**: it shows
  the space and opens Herdr's new-tab menu under the glyph. A worktree has it too; a space of
  another machine has not.
- **Waiting** lists the agents under **Needs you**, **Done**, **Working** and **Idle**. A row is the
  tab's name (or, by the `agentName` setting, the terminal's live title), `+N` for the agents it
  started, how long ago it changed state, and its program's logo. Under the pointer the logo gives
  way to the pin; a pinned agent shows its pin in place of the time. This view draws who started
  whom: every live agent another one started is beneath it, also one with a tab of its own. The
  order the rows are drawn in, in any view, is the order next-agent follows.
- **Claude Code's own subagents**, the helpers a session starts inside itself, hang from their
  session by a tree line in every view while they run. A row has the spirit of the model the
  subagent runs on, what it was asked to do, how long it has run and the logo; the model's name is
  in the tooltip. They have no pin, because a subagent is no session. A click shows the session and
  opens the subagent in the Session panel's timeline, on the right: what it was asked, its calls and
  its report. The timeline scrolls to it and marks its row for three seconds. Every one that runs
  has its row. They need the herdr-sessions mod, which looks every 5 seconds.
- **A session that asked you something needs you, however it asked**: in a dialog, on your list, or
  in the last words of its reply. Once it is at rest it shows the blocked creature, and in
  **Waiting** it is among those that need you, so **done** and **idle** mean that nothing is asked.
  An offer ("Want me to add a test?") counts too. Looking at the session changes nothing; writing to
  it does, and so does **No answer needed** on the question's card. The reply is read for Claude
  Code, Codex, Copilot and Antigravity, and not for a session that another agent started, whose
  questions go to that agent.
- **Questions** belong to the session that asked. While it has open ones, its row shows `?` and
  their number where its age was, in the colour of a blocked agent; a pinned agent keeps its pin
  beside it. Click that to show or hide them: a bulleted row for each hangs from the session, before
  its subagents, with its title (or the question itself) and its age. The bullet has the blocked
  colour when the question holds up work or ended a reply. The tooltip has the whole question, and a
  click opens it on a card: what it holds up, the choices with the recommended one marked, what
  happens without an answer, where the details are, who asked and when, and **Go to the session**.
  Escape closes the card.
- **A question outlives its session.** Those whose session is not on screen sit under **Asked by
  ended sessions**, folded, at the top of the list in every view; answer one in any session by the
  number on its card. A folded project, machine or **Waiting** heading says how many questions are
  inside. A `spaces` block alone has no session rows, so it shows none. Those on your list come from
  the `parallel-agents-taudelta` skill (its `sessions.py ask` and `settle`), and an agent settles
  them. All of them come through the herdr-sessions mod, which looks every 5 seconds.
- **Pull requests.** Once a minute per checkout (and at once when its branch changes) `gh` is asked
  for the PRs whose head is the branch, through every remote of the repository, so a fork's PR
  appears and a stranger's fork of the same branch name does not. A branch with open PRs shows all
  of them (the newest, then `+N` with the others in the tooltip); one with none shows the latest
  closed or merged. The icon and colour are the state (open, draft, merged, closed, conflicts,
  checks failed, changes requested, ready to merge); hold Cmd or Ctrl and click the number to open
  it. Without `gh`, or with `gh` signed out, one notice at the top says so (with `gh auth login` to
  copy), and no row says anything; any other failure keeps the last answer for that branch and says
  "PR may be stale", or "PR unavailable" when there was none. Only github.com remotes are asked; a
  GitLab remote is recognised, and its adapter is the one place a second forge would go
  (`flows/forge.js`).
- **Other machines** get a header (state, a ⚠ when its agents stop at logout, "rebuilt · Connect" to
  replace the profile of a machine whose core was rebuilt, the login command to copy) and fold. A
  machine whose layout is still loading shows "Loading…", and one whose layout cannot be read shows
  "Unavailable" rather than offering a new space there, which would fail.
- **Footer** has Settings, with a dot while an update is waiting for a restart, and Add machine.

Settings are in the mod's `mod.json` under `settings` (schema: `mod.schema.json`; installing the mod
again puts back the file from the clone, so make the change there):

- `pullRequests` (default `true`): `false` never runs `gh`.
- `agentName` (`"tab"` or `"title"`): what an agent's row is called.
- `git.retryAfter` (default `"15s"`): how long a checkout that could change quietly waits before git
  is asked again while the window is in front.
- `view` (`"spaces"`, `"recent"` or `"waiting"`, default `"spaces"`): where the list starts. A view
  picked on the sidebar wins once picked.
- `sort.spaces: "recent"`, from before there were views, starts the list on **Recent** when `view`
  is not set. `sort.agents` does nothing now, and the app's log says so.

Shared state: it writes `space.colors` (Herdr's own menus read it; every space gets the least used
of six hues), `tsukimori-sidebar.projects`, `tsukimori-sidebar.view`, `tsukimori-sidebar.asked`,
`tsukimori-sidebar.agent-changes`, `tsukimori-sidebar.agent-order` (the order of the agents' rows,
for the status bar's **need you**) and, when you fold it, `sidebar.width` and `sidebar.collapsed`,
and reads `pane-heads` and `mod-icons`. While no view is chosen it reads `tsukimori-sidebar.tab` and
`tsukimori-sidebar.spaces-sort`, the choices from before there were views, and never writes them.
The projects of the upstream mod (`better-sidebar.projects`) are read as a fallback and never
written. Local storage (the stamps of when each tab changed, which machines are folded) starts
fresh.

The spirit is the status mark of each session (a tab or an agent, never of a space: a space row
carries none), imported from `views/creature.js`, which `inv herdr.reload-mod` copies from
`shared/creature.js`. Not built: the compact rail under 160 px, the `branch.<name>.herdr-pr`
override, grouping agents by name prefix, sorting spaces by name, and a `combined: false` layout of
the two lists one above the other (the `spaces` and `agents` views serve that).

It runs `git` (ref reads, on the space's own machine), `gh pr list` (read-only) and `hc machine`
(`ls`, and `rm` and `add` for the repair you ask for), writes only Herdr's shared state and its own
local storage, and runs nothing at load or while `herdr-app check` loads it. Its logic is in `core/`
(pure, tested on Node, QuickJS and QuickJS-ng) and `flows/` (against a fake host); `host.js` is the
only file that imports Herdr. What the tests cannot show is how it looks and feels: rows lining up,
the tree lines meeting, the drag, the spirits' size next to the text.

## Tsukimori forest

A small pixel-art forest at the foot of the Estro sidebar: trees, moss, pools of a stream and
fireflies, on whatever colour the theme gives the sidebar, with a second, paler set for light mode.
In `config/herdr-app/mods/tsukimori-forest/`, `scene.js` places the pixels and `main.js` draws them
as rectangles. Nothing runs between clicks except the one slow timer below. A wider sidebar shows
more forest.

**The fireflies** (`fireflies.js`) glow in four steps and hop a pixel of art now and then, each at
its own pace so they drift out of step. **The kodama** (`kodama.js`) are small pale tree spirits,
one among the leaves of each tree: a glow in three steps, a lift of a pixel, and a hop and flare
when clicked. It is pixel art, so they are not animated smoothly: `sprites.js` is a view of its own
that steps them every 550 ms (`TICK_MS` in `motion.js`, the same as the sleeping animals' step), and
only it is redrawn, not the scene. A test holds the two equal, so the forest never redraws faster
than its sleepers already do. Raise `TICK_MS` to spend less. The animals keep clear of the kodama
(`habitats.js`).

**The animals** (`animals.js`) are the creatures of the agent states below, in their own coats and
asleep. Click one and it stirs a step: awake, lively, excited (pacing and turning about) and beside
itself (hopping without a break). Each click that follows takes it a step further, and left alone it
settles a step every five seconds until it sleeps again. Hover to see how it is. A narrow sidebar
has room for fewer of them. Not all sixteen fit in a wide one either, so those without a home of
their own take turns: each shake of the seed spirit draws who is out.

Each lives where it would (`habitats.js`, from the places `scene.js` records as it paints): the owl
on a branch, the bird on a treetop, the moth among its leaves, the frog in a pool, the snail on a
stone, and the rest on the moss near a tree, a stone or the mushrooms, in a second row up in the
undergrowth when the front one is full. None stands in the water or on another. An animal is sized
by the zoom as the state marks are, so an art pixel is a whole number of screen pixels; any other
size smears the pixel art.

The puffball near its right edge is the **seed spirit** (`seed.js`). Click it, or run **Shake the
seed spirit** from the palette, and its seeds blow away, it hops, and every agent gets a new forest
spirit (below): in the sidebar the old ones vanish in a puff of seeds, and the new ones come back
from the top down. The choice is shared by every mod and stays across restarts.

To have the sidebar without the forest, delete the `forest` block from the layout and keep the mod:
the agent states below need its font.

## Tsukimori clearing

Click the moon over the forest, or run **Moonlit clearing: open or close** from the palette. The
scene takes the place of the sidebar and the terminals; the panel on the right stays, for the
details. The terminals go on running behind it. **Back to work** brings everything back as it was. A
light theme shows the same place at dusk.

**The clearing** shows your agents as they are now:

- **A stone lantern** is a space, with its name. Click it to select the space.
- **A creature** is a session: the same [forest spirit](#agent-states-as-forest-spirits) as in the
  sidebar, at work, asleep, done, or in need of you, then with a red lantern over it. Click it to
  see the session in the panel on the right; double-click to go to its terminal.
- **Lights on the ground** lead from a session to one it started, which stands beside it even when
  it works in another space. Its tooltip names both.
- **Small creatures** before a session are its running subagents: three, and a number for the rest.
- **The stag** walks through when an agent finishes, and wild flowers grow where he treads. Click
  the moon in the picture to call him, or run **Moonlit clearing: call the stag**.

**The festival** is a show for all sixteen creatures, a night of about two minutes that begins
again: they prepare, a first firework startles them, they cheer the stag, dance round the fire and
fall asleep. The bar at the foot still counts who needs you.

The pictures are drawn by code, in `tasks/clearing_*.py`: the landscape as two PNG files, and all
that moves as letters of a colour font, which Herdr animates without a script.
`inv herdr.render-clearing` writes them, and a test holds them equal to the code. Three rules keep
the scene cheap (3% of one core with 14 sessions, 11% while the stag walks, measured 2026-12-22):

- **Everything moves on one beat** of 150 ms (`BEAT` in `views/draw.js`). Each change draws the
  whole window again, so changes that fall together cost one drawing.
- **The stag is a view of its own**, so his steps don't draw the rest again.
- **Nothing runs while the scene is hidden** or the window is minimized.

A pixel of the picture is 2 of the window's, or 3 or 4 in a scene over 1,600 wide, whatever the
zoom: any size between smears it. A changed font takes the next number (`FAMILY` in
`tasks/clearing_font.py`), as the spirits' does.

To have the layout without it, delete its blocks `clearing-gate` and `clearing`.

## Agent states as forest spirits

An agent's state mark is a small animated creature instead of a spinner, ring or dot: in the sidebar
and in pane headers. The session panel's header has none: the window's own title already shows it.
There are sixteen, each with an outline of its own. **Which one says what the agent costs**, in four
steps, larger as it costs more:

- **Sprout, mushroom** — Haiku.
- **Hedgehog, frog, bird, moth, hare, squirrel** — Sonnet.
- **Fox, fawn, badger, boar** — Opus, and Sonnet on `xhigh`.
- **Owl, lynx, bear** — Opus on `xhigh`, and Fable.
- **Snail** — not known: a model without a price here, or a session that was not found yet.

A Codex, Copilot or Antigravity agent goes by the list price of its model, to the step whose Claude
costs about as much, and `xhigh` raises it by one step too. The session panel's status bar finds its
model, when the agent did something and otherwise every two minutes, so a layout without the bar
keeps the snail for them.

Within a step an agent gets one from its address and the seed spirit's last shake, so it is the same
one everywhere it shows, and a shake deals new ones within each step. The tooltip on an agent's name
in the sidebar has its model and effort in words. Both come from the herdr-sessions mod, which reads
what the [status line script](#session-panel) saves, every 5 seconds: without that mod each agent
gets any of the sixteen, and without the script every agent is a snail.

The colour is still the state's, and so are the pose and the way it moves:

- **Working** — circles by a pixel.
- **Needs you** — wide-eyed, pacing to and fro and turning about, in the colour for it. It replaces
  the "Needs you" label too.
- **Done** — content, with two hops and then a wait.
- **Idle** — asleep, sending up a "z".

The moth is seen from above and looks the same turned about, so it beats its wings instead: slowly
folded and spread while it works, and in a flutter when it needs you.

The others have something of their own to do while they work: the frog leaps, the hedgehog rummages
in a pile of leaves, the owl rolls its eyes round, the mushroom bounces and puffs out spores, the
squirrel nibbles an acorn, the badger digs, the lynx bats at a firefly, the bear eats from a pot of
honey, the fox wags its tail and the sprout flaps its leaves. A sleeper breathes, once while its "z"
rises.

The pictures are 13 × 13 maps in `config/herdr-app/creatures.txt`. `inv herdr.render-creatures`
turns them into a colour font, committed under the `tsukimori-forest` mod, which Herdr animates
natively: no timer and no script runs per frame. `config/herdr-app/shared/creature.js` picks the
letters, for the Tsukimori sidebar with its line over each pane, and for the clearing.

- **A changed font takes the next number**, in its family and its file's name (`FAMILY` in
  `tasks/creature_font.py` says where else; a test holds them equal). Herdr loads each font file
  once, and a new file at the next change of the look: a theme, the zoom, a newer file time on
  `settings.json`, or a restart. Until then its letters are missing, so put the font in place first.
- **A letter's stated left bearing is where its outline starts**, or a renderer slides it there:
  with a 0, every letter with an empty first column drew a pixel to the left of where it was drawn,
  and a frame that moved sideways was put back. `tests/unit/test_herdr_creatures.py` holds it.
- **Colours are the built-in themes'** (`graphite`, `ink`, `moss`, `paper`), baked into the font: a
  custom theme's state colours don't reach the creatures.
- **Without the `tsukimori-forest` mod** there is no font, and the marks show as missing letters.

## Themes

`config/herdr-app/themes/` has two: `tsukimori`, a dark forest, and `tsukimori-mist`, a pale morning
one. Copy the JSON files to `~/.config/herdr-app/themes/`, then choose them in Settings → Look, or
with `herdr-app do app.theme '{"name":"tsukimori"}'`. `app.theme` sets the half of the layout's
theme that matches the theme's lightness, so choosing both keeps light and dark following the
system. To remove them, choose others and delete the files. Herdr's own are `graphite`, `ink`,
`moss` (dark) and `paper` (light).

## Known limits

- **Only github.com** is asked for pull requests by the Tsukimori sidebar. GitHub Enterprise and
  GitLab remotes get no badge, and `GH_HOST` doesn't change that.
- **The session panel shows Claude Code, Codex, Copilot and Antigravity.** For another program it
  says that it cannot read its sessions, and herdr-sessions does not bring them back.

## Working on the mods

[AGENTS.md](../AGENTS.md) has the gate and the rules, for a person as much as for an agent. The
tasks are `inv herdr.reload-mod` (put one mod into the running Herdr), `herdr.outline` (print what
the session panel shows for a transcript), `herdr.shot` (a picture of the window),
`herdr.sync-shared`, `herdr.render-creatures` and `herdr.pull-types`; `inv --help <task>` says what
each does. How Herdr's engine behaves, and how to probe it, is the `herdr-mods-taudelta` skill in
[agent-skills](https://github.com/TheodoreAD/agent-skills).
