# herdr-tsukimori

Mods and a layout for the [Herdr](https://herdr.dev) terminal app: a session panel that shows what
an agent has done in the focused terminal, a sidebar and toolbar, a forest of small creatures that
show agent states, and a moonlit clearing where they all meet.

> **Status.** The history of this repository up to its first release is replayed from the repository
> these mods were written in, as pull requests, so dates and sizes of the early ones are
> reconstructed. Development happens on the `develop` branch; `main` only ever holds a release.

## Install

You need Herdr desktop, started once, with `git` and [uv](https://docs.astral.sh/uv/). This puts the
session panel into Herdr:

```shell
git clone --branch v0.1.0 --depth 1 https://github.com/TheodoreAD/herdr-tsukimori
cd herdr-tsukimori
uv run inv herdr.reload-mod --mod session-panel
```

Then run **Session timeline** from Herdr's command palette. The other mods are `plans-panel` (the
open plans of the repo you are in, for the `plan-conveyor` skill), `herdr-sessions` (spaces and
Claude Code sessions back after a reboot), `tsukimori-sidebar`, `tsukimori-toolbar`,
`tsukimori-forest` and `tsukimori-clearing`; all but `plans-panel` need a place in a layout.
[docs/herdr.md](docs/herdr.md) says what each one runs, reads, writes and sends, how to place it,
how to install without uv, and how to remove it. Read that part before you install: a mod is code
that runs as you.

## Contributing

Ask for what you want in a GitHub issue. Requests are read, planned and implemented by agents under
the owner's own planning, and the maintainer does not review code. Pull requests from outside are
not reviewed as code; they are closed, or used as a specification for the change they describe. Read
[SECURITY.md](SECURITY.md) before reporting anything that touches what a mod can run or read.

## Licence

MIT, see [LICENSE](LICENSE). One layout is derived from an Apache-2.0 layout; see
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
