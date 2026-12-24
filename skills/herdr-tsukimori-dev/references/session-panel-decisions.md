# The Herdr session panel: why it is shaped this way

The panel (`config/herdr-app/mods/session-panel/`) shows the session in the focused terminal, Claude
Code's, Codex's, Copilot's or Antigravity's, as a prompt timeline. What it does is in
[its page](../../herdr-tsukimori/references/session-panel.md); what it reads is in the comments of
`flows/` and `core/`. This is what neither says.

## Constraints it was built to

- **It repeats the status line, since 2026-12-20.** The user asked for "all the info we have today
  in the status line in the session timeline window as well", which reverses the first design. Once
  left to the status line: context, cache, cost, limits, model, branch and dirty count stay in
  Claude Code's status line, which follows the user to every terminal and IDE. A per-session numbers
  card was offered and dropped for that reason.
- **Every fact has one place, since 2026-12-23.** The user wanted the statuses on the bottom bar,
  "traditionally the status bar", for one place to look at: how the focused session stands and how
  much is left are the status bar's, what the session did is the panel's. The bar replaced
  `workspace-status`. It is a view of this mod, so that the pills, the readers and git's answer
  exist once, and it reads no transcript, because it is on screen all the time.
- **It is cross-platform**: one JavaScript data layer, with the per-OS commands (stat, a ranged
  read, a listing, the process table) in `shared/os-commands.js` and an answer to each of them for
  Linux, macOS and Windows, and nothing Windows-only without an equivalent.
- **It needs no hook, no Python, no `uv` and nothing installed in Claude Code.** The mod reads
  Claude Code's files itself; Claude Code does not know the panel exists.

## One panel for several programs

Since 2026-12-23 the panel also shows Codex's, Copilot's and Antigravity's sessions, and is built so
that the next program is a file or two:

- **`flows/programs.js` is the list.** A program says how its session is found under a terminal's
  shell, where its file is, how a line of it is read, and what else is known of it. Everything after
  that, the reading in pieces, the cache, the token sums and the views, asks for a program and never
  which one it is.
- **A new program's reader makes events, not state.** `core/readers/` has a pure function for each
  that turns one record into events (a prompt, a call, its result, tokens used), and
  `core/session-events.js` folds them into the state Claude Code's transcripts make. The same events
  fill a row that is opened. A reader that wrote the state itself would have to repeat the rules for
  turns, subagents and counting once.
- **Claude Code's own reader was left as it is.** It came first, its golden files hold it to the
  byte, and its records do not map one to one: a message arrives in several records, and subagents
  have files of their own.
- **A tool is told as the tool of Claude Code's it is like**, with that tool's arguments, since the
  labels, colours and layouts are written for those. A tool that is like none shows under its own
  name.
- **Codex's session is found by folder, because nothing better can be read.** Its files name no
  process: one background program writes them for all terminals, its lock files outlive the
  sessions, and the SQLite log that has process ids cannot be read from a mod. Herdr learns a
  shell's folder at the prompt, so after `cd there; codex` on one line the folder is the old one,
  and the folder's name in Codex's terminal title settles it.
- **The records are read tolerantly.** None of these files is a documented interface, so a record or
  tool the reader does not know is passed over or shown plainly, never an error.
- **No session of anybody's is in the tests.** Their records are written by hand after real ones.

## Built here rather than adopting herdr-over9k

[herunan/herdr-over9k](https://github.com/herunan/herdr-over9k) has a timeline per prompt. It was
reviewed at `c7fa7ff` (v0.3.11, 2026-11-30, MIT) and not installed:

- It could not map a terminal to a session on Windows, and fell back to the newest transcript in the
  folder, so two sessions in one repo showed whichever wrote last.
- It covered about half of what was wanted: no PowerShell commands, no line counts, no subagents, no
  plans, and the whole transcript re-read on every change.
- **The timeline alone was safe with caveats; its full layout is not one to adopt.** The layout
  writes a rule into agents' instructions files, adds a hook and swaps the status line, updates
  itself from GitHub, and starts a headless Chrome with an unauthenticated debug port.

Borrowed from it: which transcript records are not the user's prompts.

`dissimulate/bettr` draws much the same timeline, from hooks. It has no licence, so it was read for
shape and no code was copied.

## How the data reaches the mod

- **The mod reads on a timer in its own JavaScript; there is no server and no helper process.** One
  panel does not justify a process that has to be started, secured and kept alive, and it was not a
  Python helper any longer either (ported 2026-12-21, from `session_data.py`; the golden files in
  `tests/herdr_mods/session-panel/golden/` are what that Python answered and the JavaScript must
  still answer). The Python started through `uv run --no-project` on each poll, 160 to 220 ms a run
  on a machine whose security software inspects every new process; the JavaScript starts a program
  only for what a mod cannot do itself (`stat`, a ranged read, a listing, `git`).
- **Reading is bounded.** A mod's `readTextFile` stops at 1 MiB and `exec` cuts its output at 8 MiB
  with exit code 0 and no warning, so a transcript is read in pieces cut at the last newline, one
  load parses at most 64 MiB (a huge first load is spread over polls) and a line too long to read is
  counted and stepped over. The parse is kept in memory and written to the app's data folder at most
  every 15 s, so a restart continues from the last offset.
- **Polling is paced** (`shared/polling.js`): no sooner than every 5 s, doubling to 30 s while the
  answer is unchanged, and not at all while the panel is hidden. Git's facts are cached 10 s,
  toolchain versions 5 min, the newest status-line snapshot 30 s and the terminal-to-session mapping
  60 s.
- **A terminal is mapped to its session through the process tree**, with `shared/claude-files.js`
  and `shared/process-tree.js`, which `herdr-sessions` uses too (one source each, copied by
  `inv herdr.sync-shared`). A tab that runs `claude attach <id>` has only the attach process under
  it, because a background session belongs to Claude Code's service. The process listing gives the
  id on that command line, and nothing else of any command line, and the session is the one whose
  record has it as `jobId`.

- **A slow or lost read leaves a line in `~/.config/herdr-app/data/session-panel/read-log.json`**
  (`flows/read-watch.js`). Herdr's engine ends a script that runs too long and says nothing, so a
  read can stop without an answer. `shared/polling.js` gives up on it after a minute, and the line
  says what it was doing. With `waiting` set it hung on that program or file; with `waiting` null it
  was ended in our own code, after the call in `last`. It holds call names, times and sizes, never a
  path or any text of a session.

## How the timeline is drawn

The user, 2026-12-20: more glyphs, fewer words for the stats, visual elements, commands that expand
and can be viewed, "an explorer feel", turns delimited in a pleasing way, and the tsukimori elements
only as a nice to have that leaves the theme's major colours alone.

- **One entry per tool call, detail on demand.** The timeline carries each call's kind, label and
  state; commands, outputs and diffs would be megabytes every few seconds, so `call` reads one from
  the transcript when its row opens. An answer for a session that has not grown is its stamp alone.
- **A command is labelled by its description**, which Claude Code's shell tools send and which reads
  better than the first line of a script.
- **Before it stands what the command does, not its first word** (the user, 2026-12-24: "some of
  them show the variable assignments and exports and stuff"). Of 51,618 commands on one computer,
  4,148 had a first word that said nothing (`export`, `PATH`, `S`, `for`, `timeout`); with
  `core/commands/gist.js` it is about 300, most of which do nothing but print or wait. It ranks the
  steps `core/shell-layout.js` makes and shows the first of the highest rank.
- **What differs between the shells is behind one interface** (`Shell` in `core/commands/shells.js`,
  one object for Bash and one for PowerShell; the user: "think about it holistically, for windows
  too, with some interfaces"). What is known of a program, its verbs and whether it only looks, is
  in `core/commands/programs.js` once, since `git` and `gh` are the same everywhere. **A program
  whose first words say what it does is one more line there.** The shell is the tool's and not the
  system's: Claude Code's `Bash` is Bash on Windows too, and a step inside `wsl bash -lc "…"` is
  Bash's.
- **Rows are drawn only for what is open**, and 15 turns at a time: Herdr interrupts a slow render.
- **Every section starts open and a long list is cut in the middle** (the user, 2026-12-20: "an
  ellipsis, to expand when many are visible"): a turn's first commands say what it set out to do and
  its last ones where it got.
- **A shell command is split for reading, in the data layer** (`core/shell-layout.js`), not in the
  views (the user, 2026-12-20: chained commands "on separate lines", with pipes and redirects
  highlighted, and "highlighting if it's running a python or powershell or bas script"). It is a
  lexer and a line splitter of our own, not a shell parser: it needs no dependency, it never fails
  on a command cut short, and being wrong costs a badly broken line, not a wrong run. The shapes it
  handles were taken from the commands this repo's sessions really ran.
- **A script tag means the command runs one**: an interpreter or a script file in command position,
  or given to a launcher or `&`. `git add x.py` and `rg python` have none.
- **A turn's order is the reply, then subagents, then the rest** (the user, 2026-12-20: "the
  subagents should be at the top"; and the replies "should be the first thing before the details,
  like subagents and commands and files, since that's the record of what's actually going on").
- **Glyphs come from CaskaydiaCove Nerd Font, as in the status line** (the user, 2026-12-20), with
  the mod's own icons (`icons/`) where the font is missing, so it needs no particular font.
- **The tsukimori share is small**: a creature at each turn and the agent's spirit in the header.

## How it looks

What the user settled over the looks of 2026-12-20. A new element follows these unasked.

- **Glyphs over words.** No "left", no "≈", no space inside a duration (`1h09m`), no decimals in the
  status lines' token counts. A tooltip holds the detail.
- **Everything in the header stands in a pill** with what it belongs to. Numbers have one colour and
  their units a fainter one; colour is left to glyphs, the model's name and git.
- **A glyph is never the colour of its text.** Those that stand for time share one muted blue that
  still shows (dim grey did not), wall clock and agent time have a glyph each, and a dollar sign is
  green.
- **No progress bars for the cache or the limits**: a pie for the context, a battery per limit. The
  bar under each turn was asked about twice and became a plain line.
- **Muted over contrasting.** Filled chips and bright bold names made the rest hard to read, and
  blue dividers did not belong to the theme.
- **A glyph has half a character of space after it**, by the drawn width of each glyph, and a row
  that wraps keeps its icon level with its first line.
- **A turn reads as one thing**: the reply flows from its prompt, a long one cut short, then the
  activity ribbon in a band across the card.
- **Creatures are original art, read at a glance** as a silhouette, in profile where it can be.
  Their cost ladder (`views/sprigs.js`) is fixed dollar steps, $0, 0.25, 0.75, 2, 5, 12 and 30, each
  about half as common as the one below, and four of them are split between creatures: at $1.25, at
  $2.75 and 3.75, at $8 and at $18. Checked on 2026-12-20 against 1,875 turns over 135 days: half
  cost under $0.39, nine in ten under $4.63, 99 in 100 under $34, the most $140.

Judge a change on a picture of the running app (`inv herdr.shot`), not on the headless outline.

## Testing, and what it has met

How to test a mod, probe the running app and read Claude Code's transcripts, with every trap found
doing it (the engine's half-second limit, `hc send --if idle`, one record per block of an answer,
the hash that dealt only eight casts), is the `herdr-mods-taudelta` skill in `agent-skills`. The
headless harness cannot tell how something looks, or what two mods do together: a shake of the seed
spirit passed there while the sidebar's creatures never changed.

## Choices the user made

- A turn's cost at list prices stands in for its share of the 5 hour window. Closer would be how far
  the status line's `used_percentage` moved during the turn, which counts other sessions' use too
  and moves in whole percents.
- A long reply is cut short in place. A box of its own with a scrollbar was passed over: a scroller
  inside the panel's scroller.
- **No tabs, since 2026-12-22.** The timeline is the session view. The plans were a second tab and
  are a panel of their own (`mods/plans-panel/`), because they belong to the space's folder and not
  to a session. It lists the plans of that repo and of the store, and leaves unscoped ideas out.
- **The panel is called Session.** That word is the `title` in its `mod.json`, and the toolbar's
  button takes it from there, so another name is one edit.
- No inbox of blocked and done agents: the sidebar's Waiting view already is one.
- Open panels stay per space, not per agent, so switching agents does not resize the reading area.
