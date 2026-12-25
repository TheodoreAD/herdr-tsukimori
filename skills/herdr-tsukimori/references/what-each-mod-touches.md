# What each mod touches

A mod is trusted code: Herdr does not limit what it runs or reads. This is what these do, as their
code stands. None of them has a server or counts how it is used.

Each mod's folder has a `touches.json` with the same as an exact list: the programs its code starts,
the folders under your home directory it names, the calls that reach out of it. A test fails when
the code and that file differ, when this page leaves out a program or a folder of it, and when a mod
uses a network call. The test reads the code as text, so it catches what was added and not said, and
not what somebody set out to hide.

## session-panel

A timeline of the session in the focused terminal, of Claude Code, Codex, Copilot or Antigravity:
each prompt with its reply, commands, edits, subagents, cost and time.
[How it works](session-panel.md). The same mod is the [status bar](status-bar.md) across the bottom
of a layout.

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

## plans-panel

The open plans of the repo you are in, as the
[`plan-conveyor`](https://github.com/TheodoreAD/agent-skills) skill keeps them, with their open
questions. It needs that skill and a Python. [How it works](plans-panel.md).

- **Runs**: the skill's `plans.py`, with your Python; `git` to read the history and old versions of
  plans; and, when you press **Start** on a plan, `hc send`, which types one line into an agent.
- **Reads**: the plan files the skill lists, in the repo and in its plans store.
- **Writes**: nothing.
- **Sends**: nothing.

## herdr-sessions

Saves every space, tab and agent session (Claude Code, Codex, Copilot, Antigravity), brings them
back after a reboot, and names tabs after what their session is doing.
[How it works](restore.md#getting-spaces-and-agent-sessions-back-after-a-reboot).

- **Runs**: `hc` and `herdr-app do`; the system's own shell to list processes, read very large files
  and delete the oldest of its own snapshots; `git`, to read only, in the folder of each Claude Code
  session at rest, once a minute at most, for whether its work is saved; `claude -p` to name a tab,
  or the command you set instead; and, in the panes it restores, `claude --resume <id>`,
  `claude attach <id>`, `codex resume <id>`, `copilot --resume=<id>` or `agy --conversation <id>`.
- **Reads**: Herdr's own layout and terminals, Claude Code's session records, transcripts and the
  records of a session's subagents under `~/.claude/`, `~/.cache/claude-status/` for each session's
  model and effort, while a terminal runs one of them, which session it has from the files of Codex
  (`~/.codex/`), Copilot (`~/.copilot/session-state/`) or Antigravity
  (`~/.gemini/antigravity-cli/`), the questions agents put on your list
  (`~/.local/state/parallel-agents-taudelta/questions/`), its record of who started each open
  session (`sessions/` beside it), the end of a session's transcript once each time it finishes, for
  a question to you, and, only with a naming command of your own, the screens of other agents.
- **Writes**: `~/.local/state/herdr-sessions/`, whether naming is off in its own local storage, the
  names of tabs, the spaces it restores, and in Herdr's shared state
  (`~/.config/herdr-app/shared.json`) each agent's model and effort, for the
  [forest spirits](creatures.md#agent-states-as-forest-spirits), and what each running subagent was
  asked to do in a few words and the questions that wait for you, those at the end of a reply
  included, for the [sidebar](sidebar.md#tsukimori-sidebar), and how many files and commits of a
  session at rest are not saved, for the [clearing](creatures.md#tsukimori-clearing).
- **Sends**: **the latest prompts and replies of a session go to the model that names its tab**,
  through your own `claude` and on your plan. That is on from the start. Turn it off with **Turn
  session auto-naming on or off** in the command palette.

## tsukimori-sidebar

Spaces with their branch, pull request and worktrees, agents, and projects, in the sidebar, under a
row that switches between three views. [How it works](sidebar.md#tsukimori-sidebar).

- **Runs**: `git`, to read only; `gh pr list` about once a minute for each checkout, unless
  `pullRequests` is `false`; `hc machine ls`, and `rm` and `add` when you press Connect.
- **Reads**: its own `mod.json`, and watches the git folders of the open spaces for changes.
- **Writes**: Herdr's shared state and its own local storage; the clipboard when you press copy.
- **Sends**: what `gh` asks github.com, as you.

## tsukimori-toolbar

The bar above the terminal: new tab, a search field, buttons for the right-hand panels, a menu for
what does not fit. [How it works](toolbar.md).

- **Runs**: only Herdr's own commands.
- **Reads**: its own `mod.json`, the title in the `mod.json` of a panel whose button has no label,
  and whether a file the layout ties a button to is there.
- **Writes**: Herdr's shared state and its own local storage.
- **Sends**: nothing.

## tsukimori-forest

A small pixel-art forest for the foot of the sidebar, and the font that draws agent states as
creatures. [How it works](creatures.md#tsukimori-forest).

- **Runs, reads and sends**: nothing.
- **Writes**: one value in Herdr's shared state, when you shake the seed spirit.

## tsukimori-clearing

A moonlit clearing in the place of the sidebar and the terminals, with a creature for every agent
and its subagents, and a festival of all the creatures.
[How it works](creatures.md#tsukimori-clearing).

- **Runs**: Herdr's own commands, to show and hide it and to select what you click. For the decision
  page, when you ask for it and once each time the clearing opens: the system's own shell on
  Windows, `ss` on Linux, to see whether the page is there, and your browser to show it (through
  `xdg-open` on Linux and `open` on macOS). The page itself is never asked anything.
- **Reads**: Herdr's spaces, agents and terminals, and what herdr-sessions says of them.
- **Writes**: three values in Herdr's shared state: which scene shows, whether the sidebar was open,
  and which questions you put off.
- **Sends**: nothing.
