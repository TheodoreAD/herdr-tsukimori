# How the mods are built

Seven folders of plain JavaScript in `config/herdr-app/mods/`, loaded by Herdr's own engine. There
is no build step, no server and no dependency that ships.

## One mod, five parts

- **`core/`** decides. Pure functions over plain data: parse a transcript, sort the agents, choose a
  creature. It imports nothing of Herdr's.
- **`flows/`** does the work that needs the outside: read a file, start a program, wait. It is
  written against a **Host**, a typed object of plain functions.
- **`host.js`** is the only file that imports Herdr's own modules. It makes the Host.
- **`views/`** and `main.js` draw a model and turn a click into a call of a flow.
- **`mod.json`** and **`touches.json`** are the manifest Herdr reads, and the list of what the mod
  runs, reads and sends, which a test holds to the code.

Everything but `host.js` and the drawing runs under Node in a test, on a fake Host. A test of the
architecture fails when a file imports what its part may not.

## The mods do not know each other

A mod cannot import from another one's folder, so they speak through Herdr's **shared state**.

```mermaid
flowchart LR
  files["Files of Claude Code, Codex,<br>Copilot and Antigravity"] --> sessions[herdr-sessions]
  files --> panel[session-panel]
  sessions -- "models, subagents, questions, what is not saved" --> shared[(shared state)]
  panel -- "models of the other three" --> shared
  shared --> sidebar[tsukimori-sidebar]
  shared --> clearing[tsukimori-clearing]
  sidebar -- "a click on a subagent" --> panel
```

So each can be installed alone. What is missing shows less, and never an error: without
`herdr-sessions` nobody says which model an agent runs on, and any creature will do.

Code that two mods need is written once in `config/herdr-app/shared/` and **copied** into each by
`inv herdr.sync-shared`. A copy that differs fails a test.

## What the engine forces

- **A stretch of script that runs about half a second is ended without an error.** Work that grows
  with a transcript goes in pieces, with a pause between them.
- **A program started costs 100 ms and more on Windows.** Files are read by Herdr itself, only from
  where the last look ended.
- **A mod may make and delete files only in Herdr's own folder.** `writeTextFile` writes anywhere
  under the home folder and makes the folders that are missing; `mkdir` and `unlink` are refused.
  Node allows all of it, so no unit test notices.

## Keys

The mods and the layout bind none. One that does may not need F11 or F12, which some keyboards do
not have.

## Python

`tasks/` is for development only: the gate, the fonts and landscapes, the demo, the site. Nothing of
it reaches a person's Herdr.
