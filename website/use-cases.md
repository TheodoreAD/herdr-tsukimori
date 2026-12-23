# What it is for

Six moments from a day with several coding agents, and what the mods show in each.

## You come back from lunch

Four agents ran while you were away. **Waiting** in the sidebar sorts them: who needs you, who still
works, who is done. Hover over the one with a question mark to read the question without opening the
session.

![Two agents under Needs you, one with its question shown](assets/pictures/question.webp)

A question you have dealt with elsewhere goes away with **No answer needed**. More in
[the sidebar](../skills/herdr-tsukimori/references/sidebar.md).

## An agent says "done", and you want to know what it did

The terminal shows the end of the story. The Session panel has all of it: for each prompt the files
changed with their lines, the commands with those that failed in red, and what was searched. Open a
line to see the change or the output. More in
[the Session panel](../skills/herdr-tsukimori/references/session-panel.md).

## It started five subagents

Each running subagent has its own row under its session, with what it was asked to do and for how
long it has worked. Click it, and the timeline opens at that subagent, with its prompt and every
call it made.

![A session with two subagents, one opened in the timeline](assets/pictures/subagent.webp)

## You wonder where the week's limit went

The status bar has the 5-hour and the weekly limit of each account, and when they reset. The
timeline has the cost of each prompt, so the expensive one is easy to find. The mods show this. They
do not save tokens for you. More in
[the status bar](../skills/herdr-tsukimori/references/status-bar.md).

## Windows restarted overnight

Herdr offers to restore what was open. Every space, tab and session is listed before anything
happens. Claude Code, Codex, Copilot and Antigravity sessions go on in the same conversation. More
in [back after a reboot](../skills/herdr-tsukimori/references/restore.md).

## You use more than one agent

A Codex session has the same timeline as a Claude Code one, and all four programs share one sidebar.

![A Codex session with its timeline](assets/pictures/codex.webp)

## What it does not do

- **It does not keep agents from changing the same file.** Give each its own worktree for that.
- **It does not review code.** It shows what changed, and the judgement stays with you.
- **It does not read other agents' sessions.** Cursor, Gemini CLI and others run in Herdr and appear
  in the sidebar, without a timeline, costs or restoring.
