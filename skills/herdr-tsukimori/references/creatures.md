# The creatures, the forest and the clearing

## Agent states as forest spirits

An agent's state mark is a small animated creature instead of a spinner, ring or dot: in the sidebar
and in pane headers. The session panel's header has none: the window's own title already shows it.
There are sixteen, each with an outline of its own. **Which one says what the agent costs**, in four
steps, larger as it costs more:

- **Sprout, mushroom** — Haiku.
- **Hedgehog, frog, bird, moth, hare, squirrel** — Sonnet.
- **Fox, fawn, badger, boar** — Opus, and Sonnet on `xhigh`.
- **Owl, lynx, bear** — Opus on `xhigh`, and Fable.
- **Snail** — not known: a model without a price here, or a session that was not found yet.

A Codex, Copilot or Antigravity agent goes by the list price of its model, to the step whose Claude
costs about as much, and `xhigh` raises it by one step too. The session panel's status bar finds its
model, when the agent did something and otherwise every two minutes, so a layout without the bar
keeps the snail for them.

Within a step an agent gets one from its address and the seed spirit's last shake, so it is the same
one everywhere it shows, and a shake deals new ones within each step. The tooltip on an agent's name
in the sidebar has its model and effort in words. Both come from the herdr-sessions mod, which reads
what the [status line script](what-each-mod-touches.md#session-panel) saves, every 5 seconds:
without that mod each agent gets any of the sixteen, and without the script every agent is a snail.

The colour is still the state's, and so are the pose and the way it moves:

- **Working** — circles by a pixel.
- **Needs you** — wide-eyed, pacing to and fro and turning about, in the colour for it. It replaces
  the "Needs you" label too.
- **Done** — content, with two hops and then a wait.
- **Idle** — asleep, sending up a "z".

The moth is seen from above and looks the same turned about, so it beats its wings instead: slowly
folded and spread while it works, and in a flutter when it needs you.

The others have something of their own to do while they work: the frog leaps, the hedgehog rummages
in a pile of leaves, the owl rolls its eyes round, the mushroom bounces and puffs out spores, the
squirrel nibbles an acorn, the badger digs, the lynx bats at a firefly, the bear eats from a pot of
honey, the fox wags its tail and the sprout flaps its leaves. A sleeper breathes, once while its "z"
rises.

The pictures are 13 × 13 maps in `config/herdr-app/creatures.txt`. `inv herdr.render-creatures`
turns them into a colour font, committed under the `tsukimori-forest` mod, which Herdr animates
natively: no timer and no script runs per frame. `config/herdr-app/shared/creature.js` picks the
letters, for the Tsukimori sidebar with its line over each pane, and for the clearing.

- **A changed font takes the next number**, in its family and its file's name (`FAMILY` in
  `tasks/creature_font.py` says where else; a test holds them equal). Herdr loads each font file
  once, and a new file at the next change of the look: a theme, the zoom, a newer file time on
  `settings.json`, or a restart. Until then its letters are missing, so put the font in place first.
- **Each font has a PostScript name and a blank letter `m`** that nothing draws. On Linux Herdr
  drops a font without either, with no error: the marks are then empty boxes, and the forest's
  animals other fonts' symbols.
- **The colours are in each font twice**, as COLR version 1 and version 0: Herdr draws only the
  first on Linux and only the second on Windows. Without version 1 the creatures are plain white
  silhouettes on Linux.
- **A letter's stated left bearing is where its outline starts**, or a renderer slides it there:
  with a 0, every letter with an empty first column drew a pixel to the left of where it was drawn,
  and a frame that moved sideways was put back. `tests/unit/test_herdr_creatures.py` holds it.
- **Colours are the built-in themes'** (`graphite`, `ink`, `moss`, `paper`), baked into the font: a
  custom theme's state colours don't reach the creatures.
- **Without the `tsukimori-forest` mod** there is no font, and the marks show as missing letters.

## Tsukimori forest

A small pixel-art forest at the foot of the Estro sidebar: trees, moss, pools of a stream and
fireflies, on whatever colour the theme gives the sidebar, with a second, paler set for light mode.
In `config/herdr-app/mods/tsukimori-forest/`, `scene.js` places the pixels and `main.js` draws them
as rectangles. Nothing runs between clicks except the one slow timer below. A wider sidebar shows
more forest.

**The fireflies** (`fireflies.js`) glow in four steps and hop a pixel of art now and then, each at
its own pace so they drift out of step. **The kodama** (`kodama.js`) are small pale tree spirits,
one among the leaves of each tree: a glow in three steps, a lift of a pixel, and a hop and flare
when clicked. It is pixel art, so they are not animated smoothly: `sprites.js` is a view of its own
that steps them every 550 ms (`TICK_MS` in `motion.js`, the same as the sleeping animals' step), and
only it is redrawn, not the scene. A test holds the two equal, so the forest never redraws faster
than its sleepers already do. Raise `TICK_MS` to spend less. The animals keep clear of the kodama
(`habitats.js`).

**The animals** (`animals.js`) are the creatures of the agent states above, in their own coats and
asleep. Click one and it stirs a step: awake, lively, excited (pacing and turning about) and beside
itself (hopping without a break). Each click that follows takes it a step further, and left alone it
settles a step every five seconds until it sleeps again. Hover to see how it is. A narrow sidebar
has room for fewer of them. Not all sixteen fit in a wide one either, so those without a home of
their own take turns: each shake of the seed spirit draws who is out.

Each lives where it would (`habitats.js`, from the places `scene.js` records as it paints): the owl
on a branch, the bird on a treetop, the moth among its leaves, the frog in a pool, the snail on a
stone, and the rest on the moss near a tree, a stone or the mushrooms, in a second row up in the
undergrowth when the front one is full. None stands in the water or on another. An animal is sized
by the zoom as the state marks are, so an art pixel is a whole number of screen pixels; any other
size smears the pixel art.

The puffball near its right edge is the **seed spirit** (`seed.js`). Click it, or run **Shake the
seed spirit** from the palette, and its seeds blow away, it hops, and every agent gets a new forest
spirit: in the sidebar the old ones vanish in a puff of seeds, and the new ones come back from the
top down. The choice is shared by every mod and stays across restarts.

To have the sidebar without the forest, delete the `forest` block from the layout and keep the mod:
the agent states above need its font.

## Tsukimori clearing

Click the moon over the forest, or run **Moonlit clearing: open or close** from the palette. The
scene takes the place of the sidebar and the terminals; the panel on the right stays, for the
details. The terminals go on running behind it. **Back to work** brings everything back as it was. A
light theme shows the same place at dusk.

**The clearing** shows your agents as they are now:

- **Each project has a place of its own**: by the fire, on the pond, in the ring of mushrooms, among
  the flowers, in the glade at the back, or by the mossy stones. Four smaller ones are for a project
  with one or two sessions: the shrine and the hay rick on the far meadow, the hollow in the great
  tree, and the stepping stones. The wooden sign has the space's name; click it to select the space.
  A place is lit while somebody is there, and fireflies circle the glade.
- **A project keeps its place**, over days and restarts, so you find it without reading. It is known
  by its folder. A new one takes the smallest free place that is large enough. When none is free, it
  gets the place of the project that has been away longest.
- **A place that is full** goes on over the grass beside it. After that its sign counts the rest,
  "+3", with their names when you hover over it. Who sleeps goes without a seat first, and who needs
  you last.
- **More than ten projects at once**: the eleventh has no place. The bar counts its sessions as "not
  shown", with their names, and **N** still brings you what they ask.
- **In a smaller window**, under about 1,750 px wide, there are rows as before: a stone lantern for
  each space, with its sessions beside it.
- **A creature** is a session: the same [forest spirit](#agent-states-as-forest-spirits) as in the
  sidebar and as large, at work, asleep, done, or in need of you. Its name stands beside it in one
  or two lines: 24 letters always fit, and of a longer name the end is cut. Red means that it needs
  you, and nothing else is red; in a smaller window a red lantern hangs over it too. Click it to see
  the session in the panel on the right; double-click to go to its terminal.
- **A session that another one started** is at the place of its starter, even when it works in
  another space. Its tooltip names both. In a smaller window lights on the ground lead from one to
  the other.
- **What needs you, one after the other**: press **N**, or click "2 need you" in the bar. A sheet of
  paper shows who asks and what, first what holds up work, then the oldest. **Enter** goes to the
  terminal that asks, **L** puts the question off, **Escape** puts the sheet away, and once more
  leaves the clearing. The left arrow goes back.
- **"1 for later"** in the bar is what you put off: it has no lantern here until you click that. The
  sidebar and the status bar still count it. A dialog of the agent's own is put off only until you
  open the clearing again.
- **"2 to read"** in the bar are sessions that finished and that you have not looked at since.
- **Leaves gather on who has finished**: a few in the first hour, more after one and after four, a
  heap after a day. Beside them stands how long ago it finished, and **close**: one press closes the
  session. That stands only where nothing is lost: it asks nothing, no subagent and no session it
  started is there, and git finds nothing in its folder that is not committed and pushed. Anywhere
  else the same line says what speaks against it, such as "2 files not committed".
- **A session that another one started is not yours to close**, and nothing asks you to: it gathers
  no leaves, C and X pass it over, and its line says who does it, "Main closes it", or "is being
  tidied up" when that one is gone. The `parallel-agents-taudelta` skill keeps the record of who
  started whom; one that was handed its job is yours.
- **"5 to close"** in the bar, or **C**, shows them in the panel on the right, one after the other.
  **X** closes the one shown and goes on to the next. Before the last session of a space closes,
  Herdr asks, because the space goes with it. The conversation stays on your disk, where
  `claude --resume` finds it. In a smaller window "✓" before a name marks them.
- **What is not known is never called safe**: a folder without git, and any program but Claude Code.
  Git is asked once a minute at most, so a file changed just now may not be counted yet; closing
  leaves the files where they are.
- **D**, or "Decide" in the bar, opens the page where you answer the agents' questions, in a window
  without tabs. When it is open already, that window comes forward. Outside the clearing the command
  palette has it as "Decision page". The button shows only when the page was there as the clearing
  opened; without a page you are told so. On Windows it opens in your default browser, which has to
  be Chrome, Edge, Brave or Vivaldi for a window without tabs; elsewhere it opens as a tab, and an
  open one is not found. The button says how many questions wait, as **✉ 4**, when the
  herdr-sessions mod runs.
- **Tiny creatures at a session's feet** are its running subagents, each a creature of the model it
  runs on: up to six, and from seven on five and a number. Hover over one for its name. In a smaller
  window they are small lights over the session.
- **"3 not shown"** in the bar at the foot: the meadow is full. Who sleeps is left out first, and
  who needs you last. Hover over it for their names; the sidebar has them all.
- **The stag** walks through when an agent finishes, and wild flowers grow where he treads. Click
  the moon in the picture to call him, or run **Moonlit clearing: call the stag**.

**The festival** is a show for all sixteen creatures, a night of about two minutes that begins
again: they prepare, a first firework startles them, they cheer the stag, dance round the fire and
fall asleep. The bar at the foot still counts who needs you.

The pictures are drawn by code, in `tasks/clearing_*.py`: the landscape as PNG files, with the
places (`clearing_places.py`, which also says where the seats are) and without, and all that moves
as letters of a colour font, which Herdr animates without a script. `inv herdr.render-clearing`
writes them, and a test holds them equal to the code. Four rules keep the scene cheap (about 7% of
one core with 19 sessions and 24 subagents in a window of 3840 by 2088 pixels, measured 2026-12-26
in the demo, where the sidebar and a terminal took 16%; the fireflies are up to 2% of it, and the
stag adds about 3.5% while he walks):

- **Everything moves on one beat** of 150 ms (`BEAT` in `views/draw.js`). Each change draws the
  whole window again, so changes that fall together cost one drawing.
- **The fireflies stand still.** Light goes from one spot to the next on that beat. Lights that
  really moved would have the window drawn again all the time.
- **The stag is a view of its own**, so his steps don't draw the rest again.
- **Nothing runs while the scene is hidden** or the window is minimized.

A pixel of the picture is 2 of the window's, or 3 or 4 in a scene over 1,600 wide, whatever the
zoom: any size between smears it. A changed font takes the next number (`FAMILY` in
`tasks/clearing_font.py`), as the spirits' does.

The sessions are drawn with the sidebar's font, which comes with the `tsukimori-forest` mod. To have
the layout without the clearing, delete its blocks `clearing-gate` and `clearing`.
