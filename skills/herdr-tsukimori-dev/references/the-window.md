# The window: where each fact stands, and why

The Estro layout was thought through as a whole on 2026-12-23, after its tabs had moved into the
sidebar and left the top bar empty. What each part does is in
[the guide](../../herdr-tsukimori/references/sidebar.md). This is what was decided over it, and what
was tried or passed over.

## Every fact has one place

- **Which session is this?** The line over its terminal. It is there for each pane of a split, which
  neither the top bar nor a panel can do.
- **How does it stand, and how much is left?** The status bar at the bottom, and nowhere else. The
  user: "it's easier to get used to looking at things in one place".
- **What did it do?** The Session panel.
- **What is there, and who waits for me?** The sidebar.
- **Go somewhere, run something.** The top bar.

A new fact goes to the place that answers its question. What moves to one place leaves the other:
the panel's header lost its model, context and limits when the bar got them.

Passed over:

- **The status in a second row at the top.** It takes height from the terminals, and the bottom is
  where people look for it.
- **The names of the space and session in the top bar.** The line over the terminal has them, and
  with a split the top bar could name only one.
- **The program's name** beside its logo. The user: "people using herdr aren't complete beginners,
  they will know what they are using".

## The sidebar is one list

- **Three views of one list, not two tabs and a sort menu.** Spaces, Recent and Waiting replaced a
  Spaces and an Agents tab with four orders each, most of which showed the same thing twice.
- **Projects are headings, not a tab.** They are renamed and removed on the heading, and made from a
  space's "Move to…" menu, since a project is made to put a space into it.
- **One plus sign**, in the top bar. A space's row gets its own under the pointer.
- **Every subagent has a row.** A cut-off list ("+4 more") hid what the user wanted to see.

## A question hangs under the session that asks it

A "Needs you" section above the list came first and went the next day: a question does not fit in
the sidebar's width, and the section repeated rows that stood below. Now the session's row has a
count, its questions hang under it by a short title, and a card beside the sidebar has the whole
text.

**Done means that nothing is asked of you.** Until 2026-12-23 a session with a question went red
only if the question said what it held up, which four of the first five did not, and a question in
the last words of a reply showed nothing: 45 of those were answered in one week, ten of them after
more than half an hour. Now any of them turns a resting session red. The rule is
`shared/waiting.js`, so that the sidebar, the status bar and the clearing agree. Passed over: a blue
creature with a mark, which is what was overlooked before.

Eight other tools were read for this in their source. None lists the questions under the session.
Most only say that somebody waits, some with the word in the place of the time (T3 Code, emdash),
and pass a count up to the project (Orca, werk, happy). A section of its own is vibe-kanban's
default.

Not built: answering by a click on a choice. The answer has to reach the session that waits.

## Limits of four programs

- **A window is named by its length**, not by a plan's words. Claude has five hours and a week, a
  free Codex 30 days, Copilot a month.
- **Every figure says how old it is**, because three of the four are only as fresh as the program's
  last look.
- **Antigravity is asked, seldom.** It writes its limits nowhere. Asking takes about three seconds,
  goes over the network and leaves a log file of 14 KB, so it is not done for every look.
- **Codex is not asked**, though `codex app-server` could be. Its session file has the same figures
  as of its last reply, and the answer over the network also holds the account's id.
- **These files hold account names and e-mail addresses beside the figures.** Only the named fields
  are read, and nothing else is kept.

## Buttons and panels

- **The close button is the last thing in the top bar**, in the corner, where people look for it and
  where a pointer thrown there lands. A moon for the clearing and a button that hid the panel stood
  after it until 2026-12-23. The moon over the forest opens the clearing, and a panel's own button
  closes the panel.
- **Plans is a mod of its own**, not a second view of the Session panel: it belongs to the space's
  folder. A mod's view exists only while it is on screen, so the two could share nothing anyway.
- **The toolbar decides whether the Plans button shows** (`when.file` in the button's definition).
  The panel cannot say it, since a hidden panel does not exist.
- **A button without a label takes its panel's title** from that mod's `mod.json`, so a panel's name
  is in one place.
