# Install, place and remove a mod

## Install one mod

You need Herdr desktop, started once so that `~/.config/herdr-app/` exists, `git`, and
[uv](https://docs.astral.sh/uv/). Take a release, not a branch;
[every version](https://github.com/TheodoreAD/herdr-tsukimori/tags) has its tag:

```shell
git clone --branch v0.3.1 --depth 1 https://github.com/TheodoreAD/herdr-tsukimori
cd herdr-tsukimori
uv run inv herdr.reload-mod --mod session-panel
```

The first `uv run` downloads this repository's development tools into the clone's own `.venv`. The
task then copies the mod to `~/.config/herdr-app/mods/session-panel/` and prints two lines: `check:`
should say `check passed`, and `errors:` lists what the open Herdr window complains about, `[]` when
nothing. Run it again after taking a newer release: it copies the new files over the old ones.

**Without uv**, copy the folder `config/herdr-app/mods/<name>/` of the clone to
`~/.config/herdr-app/mods/<name>/`. That is all the task does, except for `tsukimori-sidebar` and
`tsukimori-clearing`, which also need `config/herdr-app/shared/creature.js` copied to
`~/.config/herdr-app/mods/<name>/views/creature.js`.

**Install `tsukimori-forest` with `tsukimori-sidebar` or `tsukimori-clearing`.** They draw agents
and subagents with the forest's font, and show missing letters without it. Restart Herdr once after
installing it, because Herdr loads a font only when it starts.

### Put it on screen

- **session-panel** and **plans-panel** work in any layout: run **Session timeline** or **Plans of
  this space** from the command palette. The status bar needs a block, 28 px high:
  `"content": { "mod": "session-panel", "props": { "view": "status" } }`.
- **The other five need a place in a layout**, and do nothing until they have one: herdr-sessions
  saves only while it is on screen. Herdr replaces its own layouts at every start, so make a copy
  and edit that, with **Duplicate layout** in the command palette or:

  ```shell
  herdr-app do layout.clone '{"name":"main","as":"my-layout"}'
  ```

  Then add a block to the `children` of a row or column in
  `~/.config/herdr-app/layouts/my-layout.json`. For herdr-sessions, in the row at the bottom:

  ```json
  {
    "id": "sessions",
    "type": "block",
    "content": { "mod": "herdr-sessions" },
    "size": { "px": 180 }
  }
  ```

  For the sidebar, the forest, the toolbar and the clearing, `config/herdr-app/layouts/estro.json`
  in the clone has a working block of each to copy, with the toolbar's list of buttons. The clearing
  has two: `clearing-gate`, which hears its commands and takes no room, and `clearing`, the hidden
  scene beside `main`. Herdr's own manual, `~/.config/herdr-app/AGENTS.md`, describes the layout
  file; `herdr-app status` shows any error in it.

### Remove it again

1. Take its block out of your layout, or switch to another layout.
2. Delete `~/.config/herdr-app/mods/<name>/`.
3. Delete what it kept, if you want that gone too: `~/.config/herdr-app/data/session-panel/` for
   session-panel; `~/.local/state/herdr-sessions/` and `~/.config/herdr-app/herdr-sessions.json` for
   herdr-sessions. The others leave a few small values in Herdr's own state, which do no harm.

## The whole Estro layout

Estro is [munza/herdr-mods](https://github.com/munza/herdr-mods)'s layout, changed: the sidebar on
the left with the forest at its foot, the session in the middle, a panel on the right with Files,
Changes, PRs, Issues, Plans and Session, and the [status bar](status-bar.md) with herdr-sessions at
its right end. It is `config/herdr-app/layouts/estro.json`, and it also names mods of other authors
(better-changes, better-files, branch-pr, issues), which are not in this repository.

[power-user-linux-setup](https://github.com/TheodoreAD/power-user-linux-setup) installs all of it
with `inv herdr.install-mods`: the layout, these mods and themes, and the other authors' mods at
commits it has reviewed. Its
[Herdr page](https://github.com/TheodoreAD/power-user-linux-setup/blob/master/docs/herdr.md) has the
steps and what each review found.

## Useful commands

- **`herdr-app status`**: errors and current state; run it after every change to a file.
- **`herdr-app check <mod folder>`**: loads a mod once and says what is wrong. On Windows,
  `herdr-app` is a GUI program: called bare from PowerShell it prints nothing and sets no exit code,
  even for a broken mod. `inv herdr.reload-mod` shows its answer, and so does
  `Start-Process herdr-app -ArgumentList 'check', '<folder>' -Wait -NoNewWindow -PassThru`.
- **`herdr-app commands`** and **`herdr-app do <cmd> <json>`**: list and run app commands.
- **`Ctrl+Alt+Shift+Esc`** in the app: emergency reset. It sets the shown layout and `keys.json`
  aside and restores the default layout.

## Settings the mods are drawn for

`config/herdr-app/settings.json` holds the Herdr settings these mods were made and looked at with.
Nothing here installs it: set what you want in Herdr's Settings.

- **`"font": "CaskaydiaCove Nerd Font Mono"`, `"font_weight": 300`**: Cascadia with Nerd Font icons,
  from [nerdfonts.com](https://www.nerdfonts.com/). Without it the session panel uses its own icons.
- **`"minimum_contrast": 1`**: leaves the colours of programs as they are. Raise it to `1.6` if some
  program is unreadable on the theme.
- **`"telemetry": false`**: Herdr itself otherwise sends anonymous daily usage counts. Settings →
  Privacy shows each report.
