# The status bar

The bar across the bottom of the Estro layout is the session panel mod's `status` view. It says how
the focused session stands and how much is left; what the session did is in the
[Session panel](session-panel.md).

- **On the left, the focused session**: the branch with what is unpushed and uncommitted, the
  version of each toolchain the project uses (Python from its `.venv`; Node, Rust and Go when it has
  their project file), the model and effort, the context's tokens with a pie of the window filled,
  and how long the prompt cache lasts. A terminal without an agent shows the branch and toolchains
  of its folder and nothing about a model. A terminal on another machine shows the machine's name
  and what Herdr itself says of the branch.
- **On the right, the account.** **3 need you** counts the agents that are blocked and the sessions
  that wait for an answer, each session once; a click goes to the next one, round the list, in the
  order the sidebar shows. Nobody waiting, nothing is drawn. A question whose session has ended has
  nowhere to go and is not counted; the sidebar lists those.
- **✉ 4** is how many questions wait on the decision page (plan-conveyor's desk, Crowley), over all
  projects; a click opens the page. Nothing waiting, nothing is drawn. It needs the herdr-sessions
  mod, and the click the clearing.
- **Then the limits**, a program at a time, its logo first: Claude Code, Codex, Copilot and
  Antigravity, each where it has said something. For each limit there is an hourglass (a limit of
  hours) or a calendar (of days, a week or a month), a battery of what is left and the time until it
  resets. Hover one for all of it in words, and how long ago the program said it. One that is nearly
  used up turns red.

**How fresh a limit is depends on the program.** Claude Code's is the newest any session saved.
Codex writes its own down after every reply, so it is as old as your last Codex reply. Copilot's is
from the last time Copilot asked for it, which is mostly when it starts; of its quotas you see the
one that runs out first, without the editor's completions. Antigravity's is asked for by the bar
(see [what it sends](what-each-mod-touches.md#session-panel)). A limit that has reset since is not
shown until the program says something new.

**It reads no transcript.** What it says of another program's session comes from the last lines of
its file, and of a Claude Code session from what a status line script saved
(`~/.cache/claude-status/<session id>.json`, see [Session panel](session-panel.md)). Without that it
shows git's answer for the folder, and the model and effort herdr-sessions publishes. A change of
focus shows at once what was last known for that terminal. It reads again no sooner than every five
seconds, later (up to half a minute) while nothing changes, and not at all while the window is
hidden; git and the process listing are shared with the panel.

**In a narrow bar** parts go in this order: the reset times of the programs other than the one in
the focused terminal, the toolchains, the cache, that program's reset times, the effort, the other
programs' limits, the changes beside the branch, the context, the model, the limits, and last of all
who needs you. Without a program that has limits in front, Claude Code's count as that one. A long
branch name is cut short.
