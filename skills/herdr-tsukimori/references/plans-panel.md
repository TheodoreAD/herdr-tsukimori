# The Plans panel

The **Plans** button in the Estro tab bar opens a panel (`config/herdr-app/mods/plans-panel/`) with
the open plans of the repo you are in. **It follows the space, not the session**: the folder is the
live one of the space's first terminal, so another tab or another agent of the space changes
nothing. **Plans of this space** in the command palette opens it as a dialog, which works in any
layout.

It lists the plans of that repo and of the plans store: what is in progress, planned or blocked
first, then the eight most recently updated ideas, each with when it was created (its file name's
date), when it was last updated and its open questions. Under them are the eight plans finished
last, retired ones included. Times of day come from git, the first and last commit of the plan's
file, and show only where they fall on the plan's own dates: a plan written before it was committed
here shows its date alone.

- **Click a plan** that has open questions to read them.
- **The dot** of an in-progress plan is solid green when no question is open, so it is ready to be
  worked on, and a hollow amber ring while it waits for your answers.
- **Start** types one line into the focused agent, else the agent of this space selected last,
  unless that agent is working or blocked. The line sends it to the skill's `clarify` guide, so the
  agent asks you the plan's open questions one at a time and records each answer.

It asks plan-conveyor's own `plans.py`, with `python3` (`python`, then `py -3`, on Windows). Without
the skill the button is not in the toolbar, which says once what would bring it back; without a
Python the panel says so. It reads every twenty seconds, later (up to two minutes) while nothing
changes, and not at all while it is hidden. A space on another machine is not supported yet.
