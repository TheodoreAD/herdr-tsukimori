# Contributing

**Ask for what you want in a [GitHub issue](https://github.com/TheodoreAD/herdr-tsukimori/issues).**
Requests are read, planned and implemented by agents under the owner's own planning, and the
maintainer does not review code. A pull request from outside is not reviewed as code. It is closed,
or used as a specification for the change it describes. Read [SECURITY.md](SECURITY.md) before
reporting anything that touches what a mod can run or read.

## If you change the code, here or in a fork

```shell
inv dev-env.setup         # once, after cloning
inv quality.precommit     # before every commit
```

[AGENTS.md](AGENTS.md) has the rules, for a person as much as for an agent. The pages behind them
are the references of the `herdr-tsukimori-dev` skill:

- [How the mods are built](skills/herdr-tsukimori-dev/references/architecture.md)
- [Testing, and the demo](skills/herdr-tsukimori-dev/references/testing.md)
- [Releasing](skills/herdr-tsukimori-dev/references/releasing.md)
- [What the sidebar and toolbar leave out, and why](skills/herdr-tsukimori-dev/references/keep-cut-add.md)
- [Why the Session panel is as it is](skills/herdr-tsukimori-dev/references/session-panel-decisions.md)
- [Which fact stands where in the window](skills/herdr-tsukimori-dev/references/the-window.md)
- [What Herdr's engine was measured to do](skills/herdr-tsukimori-dev/references/mod-api-probe-results.md)

`inv herdr.reload-mods` puts what your checkout holds into your running Herdr, so a change is seen
without a release. A changed font needs a restart of Herdr: then it copies nothing until you add
`--restart`.

`inv --help <task>` says what a task does. The ones for the mods are `herdr.reload-mod`,
`herdr.reload-mods`, `herdr.outline`, `herdr.shot`, `herdr.sync-shared`, `herdr.render-creatures`
and `herdr.pull-types`.
