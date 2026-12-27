# The sidebar

## Tsukimori sidebar

The lists on the left of the Estro layout (`config/herdr-app/mods/tsukimori-sidebar/`), replacing
Better Sidebar. A layout places one copy per block and its `view` prop says which part: `top` (the
sidebar's first row), `lists` (the list, in the view chosen), `spaces` or `agents` alone, `footer`,
and `pane`, the line over each pane. A `spaces` block is in the user's own order, or latest activity
first while **Recent** is chosen; an `agents` block is always as **Waiting** is.

- **The top row** takes the place of Herdr's brand row: the button that folds the sidebar to a rail
  and back (the widths Herdr's own sidebar mods share), and the list's three views, each a button
  with a glyph and a word: **Spaces** (your own order, the one dragging changes), **Recent** (latest
  activity first) and **Waiting** (agents by who needs you). The chosen one is lit, and each
  button's tooltip says its order. **Waiting** has a dot in the blocked colour while an agent is
  blocked or a session waits for an answer. Where the row is too narrow for every word, only the
  chosen view says its word; narrower still, the lists draw the views on a row of their own under
  it. On the rail the row is the fold button alone. On macOS, outside fullscreen, the window's own
  buttons cover the row's left 76 px, so at the default width only the chosen view has a word there,
  and on the mac rail the lists draw the fold button. A layout without the `top` view keeps the
  views on the lists' own row; the `lists` prop `tabs` (`true` or `false`) overrides which.

- **The line over a pane** looks like the sidebar's row for the same session: its spirit, asleep
  when it is idle; its space, on the space's colour; its name; how long it has been in that state;
  and its program's logo, whose tooltip names the model. The folder shows only when it is not the
  space's own. Two agents in one tab are called by what they do. A shell shows its program's picture
  and its folder, a mod's pane the mod's name. Under the pointer are the buttons that split, zoom
  and close the pane. A layout turns it on with
  `"header": { "content": { "mod": "tsukimori-sidebar", "props": { "view": "pane" } } }` on the
  block of the panes. The age comes from the lists, so it needs them in the same layout.

- **Spaces** and **Recent** list this computer's spaces. A space's name sits on a faint wash of its
  colour, with its branch (not `main`, `master` or a repeat of the name; "detached" for a detached
  HEAD), `↑n ↓m` from its upstream, and its PR. A worktree hangs under the open main space of its
  repository. Under each space come its tabs: a tab with an agent is that agent's row, any other tab
  a row of its own with its program's icon, a tab put away shows nothing. An agent another one
  started has its one row here, in the space it works in; only a sub-agent without a tab is drawn
  beneath its starter, and only those are indented. Pinned agents sit in a group above every space.
  **Spaces** is Herdr's order; **Recent** puts first where something last changed state, a main
  space and its worktrees moving together. A main space and its worktrees move by a drag or by the
  **Move to…** arrow on its row (see [Projects in the sidebar](#projects-in-the-sidebar)); Herdr's
  own order is moved to match, so the number keys pick what the list shows. The list scrolls the
  shown space into view when something else shows it, not after a click in the list.
- **A + on a space's row** under the pointer, left of the arrow, is **New session here**: it shows
  the space and opens Herdr's new-tab menu under the glyph. A worktree has it too; a space of
  another machine has not.
- **Waiting** lists the agents under **Needs you**, **Done**, **Working** and **Idle**. A row is the
  tab's name (or, by the `agentName` setting, the terminal's live title), `+N` for the agents it
  started, how long ago it changed state, and its program's logo. Under the pointer the logo gives
  way to the pin; a pinned agent shows its pin in place of the time. This view draws who started
  whom: every live agent another one started is beneath it, also one with a tab of its own. The
  order the rows are drawn in, in any view, is the order next-agent follows.
- **Claude Code's own subagents**, the helpers a session starts inside itself, hang from their
  session by a tree line in every view while they run. A row has the spirit of the model the
  subagent runs on, what it was asked to do, how long it has run and the logo; the model's name is
  in the tooltip. They have no pin, because a subagent is no session. A click shows the session and
  opens the subagent in the Session panel's timeline, on the right: what it was asked, its calls and
  its report. The timeline scrolls to it and marks its row for three seconds. Every one that runs
  has its row. They need the herdr-sessions mod, which looks every 5 seconds.
- **A session that asked you something needs you, however it asked**: in a dialog, on your list, or
  in the last words of its reply. Once it is at rest it shows the blocked creature, and in
  **Waiting** it is among those that need you, so **done** and **idle** mean that nothing is asked.
  An offer ("Want me to add a test?") counts too. Looking at the session changes nothing; writing to
  it does, and so does **No answer needed** on the question's card. The reply is read for Claude
  Code, Codex, Copilot and Antigravity, and not for a session that another agent started, whose
  questions go to that agent.
- **✉ 2** on a space's row is how many questions wait on the decision page for the project in that
  folder; a click opens the page. A project the page keeps private has none. It needs the
  herdr-sessions mod.
- **Questions** belong to the session that asked. While it has open ones, its row shows `?` and
  their number where its age was, in the colour of a blocked agent; a pinned agent keeps its pin
  beside it. Click that to show or hide them: a bulleted row for each hangs from the session, before
  its subagents, with its title (or the question itself) and its age. The bullet has the blocked
  colour when the question holds up work or ended a reply. The tooltip has the whole question, and a
  click opens it on a card: what it holds up, the choices with the recommended one marked, what
  happens without an answer, where the details are, who asked and when, and **Go to the session**.
  Escape closes the card.
- **A question outlives its session.** Those whose session is not on screen sit under **Asked by
  ended sessions**, folded, at the top of the list in every view; answer one in any session by the
  number on its card. A folded project, machine or **Waiting** heading says how many questions are
  inside. A `spaces` block alone has no session rows, so it shows none. Those on your list come from
  the `parallel-agents-taudelta` skill (its `sessions.py ask` and `settle`), and an agent settles
  them. All of them come through the herdr-sessions mod, which looks every 5 seconds.
- **Pull requests.** Once a minute per checkout (and at once when its branch changes) `gh` is asked
  for the PRs whose head is the branch, through every remote of the repository, so a fork's PR
  appears and a stranger's fork of the same branch name does not. A branch with open PRs shows all
  of them (the newest, then `+N` with the others in the tooltip); one with none shows the latest
  closed or merged. The icon and colour are the state (open, draft, merged, closed, conflicts,
  checks failed, changes requested, ready to merge); hold Cmd or Ctrl and click the number to open
  it. Without `gh`, or with `gh` signed out, one notice at the top says so (with `gh auth login` to
  copy), and no row says anything; any other failure keeps the last answer for that branch and says
  "PR may be stale", or "PR unavailable" when there was none. Only github.com remotes are asked; a
  GitLab remote is recognised, and its adapter is the one place a second forge would go
  (`flows/forge.js`).
- **Other machines** get a header (state, a ⚠ when its agents stop at logout, "rebuilt · Connect" to
  replace the profile of a machine whose core was rebuilt, the login command to copy) and fold. A
  machine whose layout is still loading shows "Loading…", and one whose layout cannot be read shows
  "Unavailable" rather than offering a new space there, which would fail.
- **Footer** has Settings, with a dot while an update is waiting for a restart, and Add machine.

Settings are in the mod's `mod.json` under `settings` (schema: `mod.schema.json`; installing the mod
again puts back the file from the clone, so make the change there):

- `pullRequests` (default `true`): `false` never runs `gh`.
- `agentName` (`"tab"` or `"title"`): what an agent's row is called.
- `git.retryAfter` (default `"15s"`): how long a checkout that could change quietly waits before git
  is asked again while the window is in front.
- `view` (`"spaces"`, `"recent"` or `"waiting"`, default `"spaces"`): where the list starts. A view
  picked on the sidebar wins once picked.
- `sort.spaces: "recent"`, from before there were views, starts the list on **Recent** when `view`
  is not set. `sort.agents` does nothing now, and the app's log says so.

Shared state: it writes `space.colors` (Herdr's own menus read it; every space gets the least used
of six hues), `tsukimori-sidebar.projects`, `tsukimori-sidebar.view`, `tsukimori-sidebar.asked`,
`tsukimori-sidebar.agent-changes`, `tsukimori-sidebar.agent-order` (the order of the agents' rows,
for the status bar's **need you**) and, when you fold it, `sidebar.width` and `sidebar.collapsed`,
and reads `pane-heads` and `mod-icons`. While no view is chosen it reads `tsukimori-sidebar.tab` and
`tsukimori-sidebar.spaces-sort`, the choices from before there were views, and never writes them.
The projects of the upstream mod (`better-sidebar.projects`) are read as a fallback and never
written. Local storage (the stamps of when each tab changed, which machines are folded) starts
fresh.

The spirit is the status mark of each session (a tab or an agent, never of a space: a space row
carries none), imported from `views/creature.js`, which `inv herdr.reload-mod` copies from
`shared/creature.js`. Not built: the compact rail under 160 px, the `branch.<name>.herdr-pr`
override, grouping agents by name prefix, sorting spaces by name, and a `combined: false` layout of
the two lists one above the other (the `spaces` and `agents` views serve that).

It runs `git` (ref reads, on the space's own machine), `gh pr list` (read-only) and `hc machine`
(`ls`, and `rm` and `add` for the repair you ask for), writes only Herdr's shared state and its own
local storage, and runs nothing at load or while `herdr-app check` loads it. Its logic is in `core/`
(pure, tested on Node, QuickJS and QuickJS-ng) and `flows/` (against a fake host); `host.js` is the
only file that imports Herdr. What the tests cannot show is how it looks and feels: rows lining up,
the tree lines meeting, the drag, the spirits' size next to the text.

## Projects in the sidebar

Projects group the spaces in the sidebar's **Spaces** and **Recent** views, with a header per
project and its spaces and agents under it. **New project…** in the menu of a space's **Move to…**
arrow opens a name field at the top of the list, switching to **Spaces** first if another view is on
show: Enter saves, Escape leaves it, and the space moves into what was made. A new project stands at
the end of this computer's spaces; click a header to fold it. Under the pointer a header has a
**pencil**, which turns it into a name field, and a **bin**, which asks in place and removes at a
second click within 3 seconds. Removing a project closes nothing: its spaces go back to Main.
**Main** holds every space that has no other project and has neither. With no project of your own,
the list has no headers.

A space moves into a project by a drag or by the menu of its row:

- **Drag** it (the pointer has to move a few px, so a click is still a click). The dragged space and
  its worktrees are dimmed. Over another space, its worktrees or anything beneath them, a line
  across the list shows where it will land: before that group in its upper half, after it in the
  lower, in that group's project. Over a project's header, or its "Drag a space here" row, the
  header is outlined and the space joins the project. No line or outline means a release changes
  nothing, as does a release outside the list. In the **Recent** view there is no place to choose:
  over another project its header is outlined.
- **Move to…**, the arrow at the right end of a space's row under the pointer, opens a menu: **Move
  up** and **Move down** within its project (not in the **Recent** view), every project with a tick
  at its own, and **New project…**, which asks the name and moves the space in once it is saved. A
  worktree goes with its main space and has no arrow, nor has a space of another machine.

A space stays in its project across a reboot: the choice is kept by space and by folder, because
Restore recreates a lost space under a new id. A new space opened in that folder joins the same
project. This is part of the [Tsukimori sidebar](#tsukimori-sidebar), which reads the projects the
upstream mod kept once, so a machine that had some keeps them.

The tab bar of the Estro layout is the [Tsukimori toolbar](toolbar.md), and has no tabs: the sidebar
already lists every tab of every space, so a strip above the terminal only repeated it. Switch tabs
from the sidebar. A space is named by its folder, whole, on a muted chip in the space's colour. A
project's header is a divider: its name between two lines, with no fill.
