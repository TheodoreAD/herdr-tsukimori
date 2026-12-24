# herdr-tsukimori

Herdr mods that show what each coding agent did, what it cost and who needs you.

[![The Estro layout: agents by project on the left, a session in the middle, its timeline on the right](website/assets/pictures/hero.webp)](https://theodoread.github.io/herdr-tsukimori/)

[Herdr](https://herdr.dev) is a desktop app that keeps terminals and coding agents running. These
seven mods work with Claude Code, Codex, Copilot and Antigravity:

- **Who needs you** — a sidebar that puts the agents that wait first, also when the question is only
  the last line of a reply.
- **What it did** — a timeline of each session: prompts, commands, edits, subagents, time and cost.
- **What is left** — a status bar with the context and the limits of every account.
- **Back after a reboot** — every space, tab and agent session, each where it was.

**[See it on the site](https://theodoread.github.io/herdr-tsukimori/).** The pictures there and here
show invented projects.

## Install

You need Herdr desktop, started once, with `git` and [uv](https://docs.astral.sh/uv/). This puts the
Session panel into Herdr:

```shell
git clone --branch v0.3.1 --depth 1 https://github.com/TheodoreAD/herdr-tsukimori
cd herdr-tsukimori
uv run inv herdr.reload-mod --mod session-panel
```

Then run **Session timeline** from Herdr's command palette. A mod is code that runs as you, so read
[what each one touches](skills/herdr-tsukimori/references/what-each-mod-touches.md) first.
`herdr-sessions` sends your latest prompts to the model that names a tab, unless you turn it off.

Or let your agent do it: `npx skills add TheodoreAD/herdr-tsukimori --skill herdr-tsukimori`, then
ask it to install the mods you want.

## The guide

- [Install, place and remove a mod](skills/herdr-tsukimori/references/install.md)
- [What each mod runs, reads, writes and sends](skills/herdr-tsukimori/references/what-each-mod-touches.md)
- [The Session panel](skills/herdr-tsukimori/references/session-panel.md) and
  [the status bar](skills/herdr-tsukimori/references/status-bar.md)
- [The sidebar](skills/herdr-tsukimori/references/sidebar.md) and
  [the toolbar](skills/herdr-tsukimori/references/toolbar.md)
- [Everything back after a reboot](skills/herdr-tsukimori/references/restore.md)
- [The Plans panel](skills/herdr-tsukimori/references/plans-panel.md)
- [The creatures, the forest and the clearing](skills/herdr-tsukimori/references/creatures.md)
- [Themes](skills/herdr-tsukimori/references/themes.md)
- [Troubleshooting](skills/herdr-tsukimori/references/troubleshooting.md)

Tried on Windows 11, and more briefly on Linux. On macOS the mods have not been tried with Herdr
running.

## Contributing

Ask in an issue; [CONTRIBUTING.md](CONTRIBUTING.md) says how requests are handled and how the mods
are built.

## Licence

MIT, see [LICENSE](LICENSE). One layout is derived from an Apache-2.0 layout; see
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
