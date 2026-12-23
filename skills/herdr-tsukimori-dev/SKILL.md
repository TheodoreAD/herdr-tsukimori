---
name: herdr-tsukimori-dev
description: "Use when changing the herdr-tsukimori repository itself: its Herdr mods, the Estro layout, their tests, the made-up demo and its pictures, the site, or a release. Says how a mod here is built and which part may touch what, how to test something Node cannot show, what was deliberately left out and why, and the order of a release. Not for using the mods."
license: MIT
compatibility: "A clone of herdr-tsukimori with uv and Node. The demo and its pictures need Windows and Herdr desktop."
---

# Working on herdr-tsukimori

For whoever changes this repository, a person or an agent. `AGENTS.md` in the root has the gate and
the rules that hold for every change; these pages are what to read for one kind of work. They are
also the contributing part of the site.

## What this skill reads, runs and writes

- **Reads**: this repository and its own pages.
- **Runs**: the repository's `inv` tasks. `inv showcase.start` opens a second Herdr window with a
  home of its own, and `inv showcase.stop` ends that one only.
- **Writes**: the repository. `inv herdr.reload-mod` copies a mod into the running Herdr, and the
  demo keeps its made-up home in `~/.cache/herdr-tsukimori-demo/`.
- **Network**: none of its own.

## Which page

- **How a mod is put together, and what the mods tell each other** —
  [architecture.md](references/architecture.md)
- **Which test proves what, and the demo** — [testing.md](references/testing.md)
- **Cutting a release** — [releasing.md](references/releasing.md)
- **What the sidebar and toolbar leave out on purpose** —
  [keep-cut-add.md](references/keep-cut-add.md)
- **Why the Session panel is as it is** —
  [session-panel-decisions.md](references/session-panel-decisions.md)
- **Which fact stands where in the window** — [the-window.md](references/the-window.md)
- **What Herdr's engine was measured to do** —
  [mod-api-probe-results.md](references/mod-api-probe-results.md)

The engine in general, for any mod, is the `herdr-mods-taudelta` skill in
[agent-skills](https://github.com/TheodoreAD/agent-skills).
