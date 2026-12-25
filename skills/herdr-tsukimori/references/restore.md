# Everything back after a reboot, and tabs that name themselves

## Getting spaces and agent sessions back after a reboot

After a reboot most agents are gone even where the space survived, and on Windows the spaces can go
too ([why](troubleshooting.md#windows-notes)). Herdr itself goes on only with a program that told it
how, in a terminal that is still there: of these four, Copilot was seen to come back that way. The
**herdr-sessions** mod (`config/herdr-app/mods/herdr-sessions/`) keeps a copy:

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

A session you gave a title, with `claude --name` or `/rename`, has that title put on its tab: no
model is asked, one request is not too few, and a later `/rename` is followed. A title past 48
characters is cut.

Claude Code titles any other session once, from its first prompt. The herdr-sessions mod renames a
tab when its session has moved on. A turn counts when something was really asked or done, not a
short "yes" that ran nothing; a session is named again once two such turns have passed, or one and
twenty minutes, at most three tabs a run. The model sees the turns back to the last few that counted
and keeps the current name when it still fits. It is on unless you run **Turn session auto-naming on
or off** from the palette; **Name sessions now** names them all at once.

- **A name you typed is left alone**, also when the session has a title. Rename a tab to nothing to
  hand it back.
- **It spends from your plan.** A call is one or two thousand tokens of Haiku, well under a tenth of
  a cent at list prices, run as `claude -p` with no tools, settings or saved session.
- **Other agents** are read off their terminal's screen, and only named when `namer_command` in
  `herdr-sessions.json` says which model may see it: a command that takes the question as its **last
  argument** and prints the name. It then names every session, so a local model works too. The
  question is cut to 12,000 characters, which is below a Windows command line.
