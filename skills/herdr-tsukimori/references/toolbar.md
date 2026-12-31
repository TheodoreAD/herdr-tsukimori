# The toolbar

What the toolbar and the sidebar deliberately leave out of the upstream mods they replaced, and why,
is in
[the list of what was kept, cut and added](https://github.com/TheodoreAD/herdr-tsukimori/blob/main/skills/herdr-tsukimori-dev/references/keep-cut-add.md).

The bar above the terminal in the Estro layout (`config/herdr-app/mods/tsukimori-toolbar/`),
replacing Better Tabs. It draws, left to right: the **+** (Herdr's new-tab menu), the **Go to**
field and the **Commands** button in the empty middle, the panel buttons (Files, Changes, PRs,
Issues, Plans, Session), the **⋮**, and the window's own buttons where the layout has to draw them
(minimise, maximise or restore, close; Windows and Linux with no title bar). Those are as tall as
the bar and end at the window's edge, so a pointer thrown into the corner closes.

- **Go to a space, tab or agent** opens Herdr's picker (`mod.open picker`), as the search button of
  Herdr's own sidebar row does, and shows the keys bound to it (none when none are bound). It is 200
  to 420 px wide, centred in the room the buttons leave; in less it is a search icon, and where that
  does not fit either it goes. It never sends a button to the ⋮, and the rest of the middle drags
  the window.
- **Commands**, beside the field, opens Herdr's command palette (`app.palette`), which finds
  commands only, and shows the keys bound to it. It is there while the field beside it has 300 px,
  enough to say all of what it finds.
- **✉ Crowley**, before the panel buttons, opens the decision page and says how many questions wait
  there, over all projects. It is there while the herdr-sessions mod runs on a computer with
  plan-conveyor's desk, and the click needs the clearing.
- **Panel buttons** show or hide their panel, and the one on show is selected: click it again to
  close the panel. **Hold a button and move** (400 ms and 12 px by default) to drag it: a line shows
  the gap it will land in, and the order is saved on release. A quicker press is a click. Drop it on
  the **⋮** to hide it.
- **The ⋮** lists what is hidden and what has no room on the bar. A click on a row does what the
  button does; the **pin** puts the button back, at the front of the bar. The arrow keys, Enter and
  Escape work in the menu. A button that has no room stays reachable from here, never lost.
- **Every button by keyboard.** The mod answers a command per button,
  `tsukimori-toolbar.button:<id>` (`button:files`, `button:session`, ...), and
  `tsukimori-toolbar.overflow` (opens the ⋮), `tsukimori-toolbar.next-panel` and
  `tsukimori-toolbar.previous-panel` (cycles the panels in the bar's order), and
  `tsukimori-toolbar.toggle-panel` (hides the panel, or brings back the last one). The last four are
  in the command palette. Bind keys to them in `keys.json`. Nothing here edits that file: once it is
  edited, Herdr treats the whole of it as yours and stops adding new default shortcuts.
- **Which panel each space had open is remembered**, by space and by folder, so it comes back after
  a reboot, when Restore recreates a space under a new id. A space seen for the first time has its
  panel closed. The memory is the layout's `rememberPanels` prop (`{ container, stack }`, or `false`
  to turn it off); it starts empty, nothing is carried over from Better Tabs.
- **The buttons are the layout's `buttons` prop**: `id`, `label`, `icon` (a bundled name, `file` or
  `changes`, or an svg path under the app folder), `tooltip`, `group` (a separator shows between
  groups), `when` and `action`: `panel` (`container`, `stack`, `target`) or `command` (`name`,
  `args`). An unusable definition is left out and logged by name. **A panel button with no `label`
  takes the title of the mod its panel shows**, from that mod's `mod.json`, so a panel is named in
  one place.
- **`when` says when a button shows**: `node`, a layout node that must be there and not hidden, and
  `file`, a file that must exist (`~/` is the home folder). A button whose file is missing is in the
  ⋮ neither; the file is looked for again every minute, and `hint`, what would bring the button
  back, is said once. The arrangement is saved in Herdr's shared state under
  `tsukimori-toolbar.arrangement`, as
  `{ "<layout>": { "order": ["<id>", ...], "hidden": ["<id>", ...] } }`: by button id, per layout,
  so a button added or removed later does not disturb it.

Two settings, in the mod's `mod.json` under `settings` (its schema is `mod.schema.json`; installing
the mod again puts back the file from the clone, so make the change there): `drag.delay` (how long a
press waits before it can drag; a number of ms or `"400ms"`, `"1s"`) and `menu.width` (px, default
240).

It runs only Herdr's own commands, reads what is listed above, and writes nothing but Herdr's shared
state and its own local storage. Its logic is in `core/` (pure, tested on Node, QuickJS and
QuickJS-ng) and `flows/` (tested against a fake host); `host.js` is the only file that imports
Herdr. What the tests cannot show is how it looks and feels: the width the bar estimates for a
button (about 7 px a character plus padding, a guess), the drag, the theme.
