# The Session panel

The **Session** button in the Estro tab bar opens a panel in the right-hand stack that follows the
focused terminal. It shows the terminal's Claude Code, Codex, Copilot or Antigravity session as a
timeline, one card per prompt, newest first and the newest open.

**Every number in these lines has one colour**, its unit or sign fainter, and token counts are whole
(`2M`, `45k`); hover for the decimals. Colour is left to the glyphs, the model's name, git and the
green dollar sign. The glyphs that stand for time share one muted blue.

**The header** has the session's title, then a row of what the session did: wall clock time and
agent time (the part spent waiting on the model, with a spark for its glyph), its cost, prompts,
subagents, commands, files changed and tool calls, and the tokens in and out, then how many were
stored, new and cached. A panel too narrow for one row breaks it before the tokens.

**How the session stands and how much is left are the [status bar](status-bar.md)'s.** In a layout
without the bar the header shows them too: the branch with what is unpushed and uncommitted, the
toolchains, the model and effort, the context, the prompt cache and the limits. The block's `header`
prop, `"short"` or `"whole"`, decides it either way.

Claude Code tells the limits, the exact cost and the context's share only to a status line, so they
show once a status line script of yours saves its input to
`~/.cache/claude-status/<session id>.json`.

**Tokens read come three ways.** _Stored_ was read and saved to the prompt cache for later calls, at
1.25 times the input price for five minutes or twice for an hour. _New_ is read at the input price
and not saved. _Cached_ was read back from the cache, at a small fraction of the input price: every
call sends the whole conversation again, so it grows with the number of calls and dwarfs the rest.
**The up arrow is therefore stored and new together**, in the header, on a turn and on a subagent:
what the model was sent that the cache did not hold, which can be weighed against the down arrow,
what it wrote. When the cache lapses the conversation is stored again, and counts again.

**The glyphs are drawn with CaskaydiaCove Nerd Font**, from
[nerdfonts.com](https://www.nerdfonts.com/). Without it the panel uses its own icons and short
words, and the code font.

**Between turns is a turn's heading**: its creature, when it began (the time today, `MM/DD HH:MM`
before that, the year too when it isn't this one; hover for the exact moment), its cost, how long it
took, its subagents, commands, files with lines added and removed, failed calls, tokens in and out,
and a moon with how long nothing happened before it.

**A card** holds the prompt and, when open, the reply under it (a long one cut short until you ask
for the rest), marked with an arrow, with the earlier replies folded below. The **activity ribbon**
has a band of its own under a line across the card: one segment for each run of tool calls of one
kind (yellow commands, green edits, blue lookups, purple subagents, red failures), wider for longer
runs; click a segment to open that call.

**A status line repeats what the header and the status bar show.** Herdr sets `HC_TERMINAL_ID` in
its terminals, so a status line script can print nothing when it finds that.

**A turn's creature** is chosen by what the turn cost at the API's list prices: a sprout under
$0.25, a mushroom from there, a butterfly from $0.75, a moth from $1.25, a squirrel from $2, a hare
from $2.75, a fox from $3.75, a badger from $5, a boar from $8, a lynx from $12, a bear from $18
and, from $30, a stag spirit with light in its antlers. The cost is beside the time, and hovering
the creature says how many tokens were read and how much of that from the cache. A subscription is
not billed this way, and Anthropic does not publish how tokens count against the 5 hour and weekly
limits; list price is the closest measure of one turn's share, since it weighs output, cache writes,
cache reads and the model as they cost.

**Under the ribbon an open card** is a tree: Subagents, Commands, Files (grouped by folder),
Explored (reads, searches, web) and Other. The lists start open; a long one shows its first and last
rows (six for files), and `⋯ N more` shows the rest. Every row opens. A file shows the lines each
edit changed, and its segments how large the change is, on one scale that fills at 1,000 lines,
green for added and red for removed. The two arrows in the header open or close every turn, and the
palette also has **open the latest command and edit**, **open the latest subagent** and **the latest
command's output in a window** (bind `session-panel.latest`, `.subagent` or `.output` in `keys.json`
for a key).

**In Explored, a path is set off as code on its own ground**, and a search as its pattern and where
it looked. Regular expressions and globs are coloured by their parts, there and in commands: the
pattern of `rg`, `grep`, `sed` and `Select-String`, and what follows `-match`, `-replace` or
`-split`.

**A command's row says what it does**, with a pill for each step that acts, in the order they run:
`git add`, `commit`, `push`, a program named once. The step that matters most is in colour and the
others are faint. Three pills at most, fewer beside the description its agent gave the command; a
dim `+3` counts the steps with no room, and hovering names them all. A step that only looks has no
pill beside one that acts. A file that is written is `write notes.md`, a step run for each of
several things says `each`, and one run only on a condition says `if`. A command with one step and
no description shows the rest of that step. What only gets things ready is left out: `export`,
variables, `cd`, waits, and wrappers such as `timeout`, `uv run`, `wsl` and `Start-Process`. Bash
and PowerShell are both read this way.

**An opened command is drawn as its steps**, one chip a line, with the `|`, `&&` or `||` that joins
it in the margin (hover it for what it means). Blocks and `case` arms are indented, and redirects
stand on their own ground. A here-string, a heredoc or a program given to `python -c` or `bash -lc`
is a block under the step that takes it, highlighted as Python, PowerShell or Bash; a commit message
is shown as prose. A block shows its first six lines and `⋯ N more lines` opens all of it in place,
as `⋯ N more steps` does for a long chain. A row that runs a script says so with a `py`, `ps` or
`sh` tag, unless the program's name does. Under the steps is the start of the output, with buttons
to copy either and to open the whole in a window.

**A subagent opens** to its kind, model, time and tokens, what it was asked (`⋯ N more lines` shows
all of a long request), every call it made (each opening like the session's own) and the report it
came back with. It reads as running until its own transcript says it has ended, not merely been
launched.

"In" is everything the model read, most of it usually from the cache. The counts are what the API
reported to Claude Code, so a call it does not record, such as writing a compaction summary, is
missing. The panel draws the newest 15 prompts; the row at the bottom shows 15 more.

**Session timeline** in the command palette opens the panel as a dialog, which works in any layout.

**Copilot's sessions look the same**, with these differences:

- The cost is Copilot's own count of its credits, at a cent each, not a list price.
- The context's share is of the most tokens a prompt may have, which Copilot writes down itself.
- An edit of several files is a row for each file. A command that ended with an error counts as
  failed, though Copilot calls every command it could start a success.
- What Copilot tells itself, to go on alone or to start a subagent, is not shown as a prompt of
  yours.
- `/new` and `/resume` change the session within one program, and the panel follows within 15
  seconds.

**And so do Codex's**, with these:

- **Which session a terminal has is worked out, not known**: Codex writes down no process. It is the
  session of the terminal's folder that had the last prompt. Two Codex in one folder both show that
  one, and a session you resume shows once you have prompted it.
- The cost is at OpenAI's list prices, as Claude's is at Anthropic's. A model whose price the panel
  does not know adds nothing.
- Codex writes a command down when it has ended, so one that still runs is not shown yet.
- A subagent's label is the first line of its prompt, since Codex gives it only a name.

**And Antigravity's**, with these:

- The cost is at Google's list prices for the Gemini API.
- It does not say how large a model's context is, so the context has its tokens and no share.
- A subagent's start is a row with what it was asked. What the subagent then does is not shown: it
  is in a conversation of its own, which the panel does not read.

A session nobody named is called by its first prompt.

It needs no hook, nothing installed in Claude Code, and **no Python and no `uv`**: the mod reads
`~/.claude/projects/<folder>/<session>.jsonl` itself, in JavaScript, and finds the terminal's
session the way `herdr-sessions` does (both mods share that code). Copilot's file is
`~/.copilot/session-state/<session>/events.jsonl`, and a file beside it names the process that has
the session open. It keeps its parse in memory and in Herdr's own data folder
(`data/session-panel/`), written at most every 15 seconds, so a refresh, or a restart, reads only
what was added; a transcript is read in pieces of at most a megabyte, whatever its size. It reads
again no sooner than every five seconds, later (up to half a minute) while nothing changes, and not
at all while the panel is hidden. A call's full command and output are read from the transcript only
when its row is opened. There is no terminal command for the panel.

A terminal on another machine is not supported yet.
