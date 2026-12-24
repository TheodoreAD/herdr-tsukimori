---
name: herdr-tsukimori
description: "Use when somebody wants to install, set up, place, update or remove one of the herdr-tsukimori mods for the Herdr desktop app, or asks what one of them shows or does: the session timeline and its costs, the status bar with the limits, the sidebar that says which agent waits, bringing spaces and agent sessions back after a reboot, tab names, the forest creatures and the clearing, the Estro layout or its themes. Also when one of these mods shows an error, stays empty or does not come back, and when somebody asks what they run, read, write or send."
license: MIT
compatibility: "Herdr desktop (`herdr-app`). Installing needs git and uv, or a copy by hand. Tried on Windows 11, and more briefly on Linux; not yet with Herdr running on macOS."
---

# The herdr-tsukimori mods

Seven mods and a layout for [Herdr](https://herdr.dev), for the people who use them. The pages in
`references/` are the documentation itself, the same text as on the site. Read the one page that
answers the question, not all of them.

## What this skill reads, runs and writes

- **Reads**: its own pages.
- **Runs**: nothing by itself. The commands in the pages are for you to run after the person agrees.
- **Writes**: installing a mod copies files into `~/.config/herdr-app/mods/`.
- **Network**: `git clone` of this repository, for an install.

## Before you install anything

A mod is code that runs as the person. **Say what it runs, reads, writes and sends, and ask**, from
[what-each-mod-touches.md](references/what-each-mod-touches.md). Two things to name every time:
`herdr-sessions` sends the latest prompts and replies to the model that names a tab, and the status
bar asks Google for Antigravity's limits. Both can be turned off.

## Which page

- **Install, place in a layout, update, remove** — [install.md](references/install.md)
- **What a mod runs, reads, writes and sends** —
  [what-each-mod-touches.md](references/what-each-mod-touches.md)
- **What an agent did, and what it cost** — [session-panel.md](references/session-panel.md)
- **Cost, context and limits at the foot of the window** — [status-bar.md](references/status-bar.md)
- **Which agent waits, projects, pull requests** — [sidebar.md](references/sidebar.md)
- **After a reboot, and tabs that name themselves** — [restore.md](references/restore.md)
- **The bar over the terminal** — [toolbar.md](references/toolbar.md)
- **Plans of the repository** — [plans-panel.md](references/plans-panel.md)
- **What a creature means, the forest, the clearing** — [creatures.md](references/creatures.md)
- **Colours** — [themes.md](references/themes.md)
- **Something is wrong** — [troubleshooting.md](references/troubleshooting.md)

## Three facts that save a detour

- `session-panel` and `plans-panel` work in any layout, from the command palette. The other five do
  nothing until the layout has a block for them.
- Herdr replaces its own layouts at every start. Change a copy.
- After any change, `herdr-app status` lists the errors, and `[]` means none.
