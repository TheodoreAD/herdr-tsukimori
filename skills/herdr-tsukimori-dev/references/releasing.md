# Releasing

`main` holds releases only. Work goes to `develop` through squashed pull requests.

1. **Run the demo** from an empty home ([testing.md](testing.md)). Read `herdr-app status` and the
   right end of the status bar.
2. `inv gitflow.release-start --bump minor`, and change the version in the install commands of
   `README.md` and `install.md`.
3. Write the notes while the pull request is open, for two readers: somebody who installs for the
   first time, and somebody who upgrades. A layout a person already has is never replaced, so every
   change to `estro.json` is an action for them.
4. Try the install commands of the notes from a fresh clone of the release branch.
5. `inv gitflow.release-finish`, merge with a **merge commit**, then `inv gitflow.release-finalize`
   tags it and opens the sync back into `develop`, merged the same way.
6. The merge into `main` publishes the site (`.github/workflows/site.yml`), so it always describes
   the last release. `inv docs.build` and `inv docs.serve` show it before that.

**Every tag gets a GitHub release**, with what changed since the tag before it, also when nobody was
told about that one. A fault found later is written into the notes of a release that is still a
draft, with the version that fixes it.

The maintainer publishes the GitHub release. A published one is immutable: its tag cannot be moved.
