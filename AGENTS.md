# Agent instructions for herdr-tsukimori

Cross-tool instructions for AI coding agents working in this repository. There is no `CLAUDE.md`:
Claude Code reads this file itself, and a `CLAUDE.md` anywhere on the path would switch that off.

## What this is

Mods and a layout for the [Herdr](https://herdr.dev) terminal app, in `config/herdr-app/`: the
`mods/` (plain JavaScript that Herdr's own engine loads, no build step), the `layouts/`, `themes/`,
`shared/` modules and `types/`. `tests/herdr_mods/` holds their unit tests and
`tests/herdr_mods_integration/` the slow tier. `tasks/` is Python: repo-tasks' shared tasks plus the
`herdr` and `showcase` ones; `tasks/demo/` is the made-up computer the site's pictures come from.

**The documentation is the skills' references, and there is no other copy.**
`skills/herdr-tsukimori/` is for the people who use the mods, `skills/herdr-tsukimori-dev/` for
whoever changes them. `README.md` and `CONTRIBUTING.md` lead into them, and `inv docs.build` puts
the site together from them and `website/`. Before you change something, read its page there:

- how a mod is built, and what the engine forces:
  [architecture.md](skills/herdr-tsukimori-dev/references/architecture.md)
- which test proves what, and the demo:
  [testing.md](skills/herdr-tsukimori-dev/references/testing.md)
- what was left out on purpose:
  [keep-cut-add.md](skills/herdr-tsukimori-dev/references/keep-cut-add.md)

A change to what a mod shows or touches changes its page in the same pull request.

Before changing a mod, load the `herdr-mods-taudelta` skill (from `agent-skills`) for what Herdr's
engine has and lacks, and how to probe the running app without leaving anything behind.

## The gate

```shell
inv quality.precommit   # fix, then check: ruff, dprint, Biome, tsc --checkJs, basedpyright, every test
```

Run it before every commit, markdown included. **Never call `ruff`, `dprint`, `biome` or `tsc`
directly**: `inv quality.*` bakes in the flags, and the JavaScript tools come from this repo's
lockfile (`inv javascript.install`), never from a global install. CI runs the same gate and the
version rules (`inv semver.verify`) on every pull request.

## Rules that fire while you are editing something else

- **Put a finished change to a mod or a theme into the owner's Herdr without asking**: once it is
  merged, run `inv herdr.reload-mods` from a clean checkout of `origin/develop` and say what they
  will see differently. An older checkout takes back what others merged, and one with unmerged work
  brings that too. **Never restart Herdr for it without their yes** (`--restart`, which a changed
  font needs): agents work in it, and somebody may be typing.
- **No stretch of script may run longer than about 300 ms without a pause.** Herdr's engine ends one
  at roughly half a second with no error, and a task that set `busy` first then never clears it.
  Parsing or walking anything that grows with a transcript goes through `shared/slices.js`'s
  `eachPiece` and the Host's `pause`. A Node test cannot see this.
- **A mod cannot import outside its own folder**, so `config/herdr-app/shared/` is copied into each
  mod that uses it. Edit the source, run `inv herdr.sync-shared`, and commit the copies with it: a
  copy that differs fails `tests/unit/test_herdr_shared.py`.
- **A file listed in `config/herdr-app/tsconfig.strict.json` never leaves it.** Type new code with
  JSDoc, and add a file once all its parameters are annotated.
- **The golden files** (`tests/herdr_mods/**/golden/*.json`) are written whole by their generators
  and excluded from dprint. Regenerate, never hand-edit.
- **The session panel shows the focused terminal's session**, which may be a private one. Do not
  switch tabs to get a picture, and put nothing seen there into a file, a commit or an issue.
- **What CI does is not in this repository.** The workflows call repo-tasks' shared ones at `ci-v1`,
  and `[ci]` in `repo-tasks.toml` says what this repository wants from them. repo-tasks itself is
  pinned in `pyproject.toml`.
- **No GitHub topics `herdr-mod` or `herdr-layout`, and no listing in a directory, until the owner
  says the repository is ready.** Those are what make Herdr's tooling find and enrol it.

## Branches, pull requests, releases

- **`main` holds releases only.** Every change goes to `develop` through a pull request, squashed. A
  release or a hotfix goes to `main` through a pull request merged with a **merge commit**, and the
  sync of `main` back into `develop` is merged the same way. A squash there leaves `develop` with a
  conflict at the next release.
- **Keep moving on `develop`: merge your own pull request into it once its checks pass** on the head
  commit, without asking. The owner is the only reviewer. A release, a hotfix and anything that
  publishes still wait for the owner's word.
- **Never push to `main` or `develop`**; the rulesets refuse it. The `guard` check fails any pull
  request into `main` that is not `release/*` or `hotfix/*`.
- Releases are `inv gitflow.release-start`, `release-push`, `release-finish`, `release-finalize`;
  hotfixes the `hotfix-*` ones.
  `inv protect.status --main-checks "check,guard" --develop-checks "check"` says whether the
  rulesets are still as intended; without the check names it reports the required checks as a
  difference.
- The version lives in `pyproject.toml`; repo-tasks writes it to `config/herdr-app/package.json`
  too. `develop` holds `X.Y.0.dev0`. Never edit either by hand.
- The pull request description, the squash commit and the release notes have different readers and
  different lengths; the `pr-scribe` and `release-herald` skills write them, and a description over
  about 500 words is a sign the reasoning belongs in the commits.

## Running the Python half

`inv dev-env.setup` once after cloning, then plain `pytest` and `inv`, not `uv run`.
