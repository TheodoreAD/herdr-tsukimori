// Session panel: what the session of the agent in the focused terminal has done, for each program
// flows/programs.js knows. A card for each prompt with its numbers and the shape of its work, and inside
// an open card an explorer of the commands, files, lookups, subagents and reply, where each row opens.
// Newest prompt first, and the newest one open (views/timeline.js).
//
// The panel reads the programs' session files itself, in JavaScript
// (flows/service.js over host.js, with the pure parts in core/), so it needs no Python, no uv, no hook
// and nothing installed in the programs.
//
// The same mod is the status bar across the bottom of a layout, as the block with `"props": { "view":
// "status" }` (views/status-bar.js). Where the layout has it, the panel's header leaves out what the bar
// shows; the panel's `header` prop, "short" or "whole", overrides that.
//
// Follows the focused terminal: it looks up the terminal's shell pid and asks the service for the
// session running under it. A terminal on another machine is not supported yet.
//
// Reading is paced by shared/polling.js: no sooner than every five seconds, later while nothing changes,
// and not at all while the panel is hidden.

import { ScrollHandle, v_flex } from "gpui-base";
import { View } from "gpui-kit";
import {
  agents,
  checking,
  focused,
  layout,
  nextCommand,
  openOverlay,
  props,
  shared,
  terminals,
  theme,
  window,
} from "herdr";
import { hasView } from "./core/layout-tree.js";
import { OPEN_CALL_KEY, openCallOf } from "./shared/open-call.js";
import { isLostRead, nextPollDelay, POLL_MIN_MS } from "./shared/polling.js";
import { SIZE } from "./shared/type-scale.js";
import { callWindowView, openCallWindow } from "./views/call-window.js";
import { StatusBar } from "./views/status-bar.js";
import { timelineView } from "./views/timeline.js";
import { answer, errorText, panel, titleOf } from "./views/ui.js";

const CHECK_MS = 500; // how often to look for a changed focus or a call to open, which is cheap
const SLOW_READ_MS = 400; // a read slower than this shows the reading mark in the header
const SEEN_TERMINALS = 6; // how many terminals' last timelines are kept for coming back to
const NO_SESSION = /^no running (.+) session/u; // the service's words for it
const FOCUS = "Focus a terminal that runs an agent.";
const FRAME_MS = 60; // long enough for a frame to be laid out, which a scroll waits for
const MARKED_MS = 3000; // how long a row that was opened from elsewhere stays marked
const TURNS = 15; // turns drawn at first, and added by each press of "older"
const LOCAL_TERMINAL = /^t[0-9a-z]+$/;

/** @typedef {import("gpui-kit").Context} Cx */
/** @typedef {import("./views/types.js").Turn} Turn */
/** @typedef {import("./views/types.js").Call} Call */

export default class SessionPanel extends View {
  /**
   * @param {unknown} _props
   * @param {import("gpui-kit").AsyncContext} cx
   */
  init(_props, cx) {
    // Opened from a call's row with that call to show, the mod is its window instead.
    /** @type {import("./views/call-window.js").CallWin | null} */
    this.window = props()?.call ? openCallWindow(props(), cx) : null;
    if (this.window) return;
    /** @type {StatusBar | null} */
    this.bar = props()?.view === "status" ? new StatusBar(cx) : null;
    if (this.bar) return;
    /** @type {import("./views/types.js").SessionData | null} */
    this.data = null; // the timeline for the focused terminal
    this.message = FOCUS;
    /** @type {string | null} */
    this.terminal = null; // whose session this.data is
    /** @type {Map<string | number, boolean>} */
    this.open = new Map(); // turn, section or call -> true/false, once the user has clicked it
    /** @type {Map<string, import("./views/types.js").Detail>} */
    this.details = new Map(); // call id -> {data} or {message}, read when its row is opened
    this.limit = TURNS;
    this.scroll = ScrollHandle.new(); // where the timeline is
    /** @type {string | null} */
    this.marked = null; // the call whose row was just opened from elsewhere
    /** @type {{ turn: Turn, call: string } | null} */
    this.bringing = null; // that call's turn, and the call whose details make it as tall as it will be
    /** @type {string | null} */
    this.copied = null; // which copy button shows its tick
    this.busy = false;
    this.busySince = 0; // when the read in flight began
    this.readId = 0; // which read is current: a lost read that answers late must not clear a newer one's busy
    this.reading = false; // that read has taken long enough to say so, in the header
    /** @type {string | null} */
    this.problem = null; // why the last read failed, while the screen still shows the one before
    /** @type {Map<string, import("./views/types.js").SessionData>} */
    this.seen = new Map(); // terminal -> the last timeline read for it, shown again while it is read anew
    /** @type {number} */
    this.openedAt = 0; // which note of a call to open was carried out last
    this.last = 0;
    this.every = POLL_MIN_MS; // the wait before the next read of the transcript, which grows while nothing changes
    if (checking()) return;
    cx.timer.every(CHECK_MS, (cx) => this.tick(cx));
    this.tick(cx);
    this.listen(cx);
  }

  // `session-panel.unfold`, `.fold`, `.latest`, `.output` and `.subagent`, from the palette, a key or
  // `herdr-app do`.
  /** @param {Cx} cx */
  listen(cx) {
    cx.spawn(async (cx) => {
      for (;;) this.command(await nextCommand(), cx);
    });
  }

  /**
   * @param {string} name
   * @param {Cx} cx
   */
  command(name, cx) {
    if (name === "unfold" || name === "fold") this.all(name === "unfold", cx);
    if (name === "output") {
      const last = (this.data?.turns ?? [])
        .flatMap((turn) => [...turn.calls].reverse())
        .find((c) => c.kind === "shell" && c.done);
      if (last) this.view_call(last);
    }
    if (name === "subagent") this.open_subagent(cx);
    if (name !== "latest") return;
    // The newest command and the newest changed file, opened.
    for (const kind of ["edit", "shell"]) {
      for (const turn of this.data?.turns ?? []) {
        const call = turn.calls.findLast((c) => c.kind === kind && c.done && !c.failed);
        if (!call) continue;
        this.reveal(turn, kind === "edit" ? "files" : "shell", call, cx);
        break;
      }
    }
  }

  /** @param {Cx} cx */
  tick(cx) {
    if (window()?.visible === false) return;
    const address = focused()?.terminal ?? null;
    if (address !== this.terminal) {
      this.terminal = address;
      // What was last read for this terminal stays on screen while it is read again.
      this.data = (address && this.seen.get(address)) || null;
      this.problem = null;
      // With nothing to show yet, a terminal that is focused is being read, whatever the last one said.
      this.message = address ? "Reading the session…" : FOCUS;
      this.limit = TURNS;
      this.details.clear();
      this.last = 0;
      this.every = POLL_MIN_MS;
    }
    // A read the engine ended without an answer would leave `busy` set for good and the panel frozen on what it
    // last drew; give up on it, say so beside the timeline, and read again.
    if (this.busy && isLostRead(this.busySince, Date.now())) {
      this.readId += 1;
      this.busy = false;
      this.reading = false;
      this.problem = "The last read ended without an answer; reading again.";
      this.last = 0;
      cx.spawn(async () => panel().lost());
      cx.notify();
    }
    // A read that is quick leaves no mark; one that is not says so, beside what is already shown.
    if (this.busy && !this.reading && Date.now() - this.busySince >= SLOW_READ_MS) {
      this.reading = true;
      cx.notify();
    }
    if (Date.now() - this.last >= this.every) this.refresh(cx);
    this.openWanted(cx);
  }

  /**
   * Keeps what is shown for a terminal so that coming back to it is instant, for a few terminals at most.
   * @param {string} address
   */
  remember(address) {
    this.seen.delete(address);
    if (this.data) this.seen.set(address, this.data);
    for (const oldest of this.seen.keys()) {
      if (this.seen.size <= SEEN_TERMINALS) break;
      this.seen.delete(oldest);
    }
  }

  /** @returns the agent in the terminal; none until Herdr has seen one */
  agent() {
    return agents().find((agent) => agent.address === this.terminal);
  }

  /** @param {Cx} cx */
  refresh(cx) {
    if (this.busy) return;
    const address = this.terminal;
    const terminal = address ? terminals().find((t) => t.address === address) : null;
    this.last = Date.now();
    if (!address || !terminal?.pid) {
      this.data = null;
      // A focused terminal with no process of its own (one that has exited) is not "nothing focused".
      this.message = address ? "No program runs in this terminal." : FOCUS;
      cx.notify();
      return;
    }
    if (!LOCAL_TERMINAL.test(address)) {
      this.message = "Terminals on another machine are not supported yet.";
      cx.notify();
      return;
    }
    this.busy = true;
    this.busySince = Date.now();
    const readId = ++this.readId;
    const limit = this.limit;
    const agent = this.agent();
    const folder = focused()?.cwd ?? terminal.cwd ?? null;
    // Claude Code writes down which process has a session, so it is found before Herdr has seen it.
    const program = agent?.program?.key ?? "claude";
    const title = agent?.title;
    // Another program in the same terminal is another session, and the last one's is not shown for it.
    if (this.data && this.data.program !== program) this.data = null;
    const known = this.data?.stamp;
    cx.spawn(async (cx) => {
      /** @type {import("./views/types.js").Answer<import("./views/types.js").SessionData>} */
      let result;
      try {
        result = answer(await panel().session({ program, pid: terminal.pid, folder, title, limit, known }));
      } catch (e) {
        result = { message: errorText(e) };
      }
      if (readId !== this.readId) return; // given up on while it ran
      if (result.data) result.data.program = program;
      const none = NO_SESSION.exec(result.message ?? "");
      this.busy = false;
      this.reading = false;
      if (this.terminal === address) {
        // Read again sooner while it changes, later while it does not (the status and facts count).
        const before = this.data && JSON.stringify([this.data.status, this.data.facts]);
        const after = result.data && JSON.stringify([result.data.status, result.data.facts]);
        this.every = nextPollDelay(this.every, !result.data?.unchanged || before !== after);
        if (result.data) {
          // An unchanged session comes back as its stamp alone: keep what is drawn.
          this.data =
            result.data.unchanged && this.data
              ? { ...this.data, status: result.data.status, facts: result.data.facts }
              : result.data;
          this.problem = null;
        } else if (none || !this.data) {
          this.data = null; // nothing runs here any more, or there was never anything to keep
          this.problem = null;
        } else {
          // A read that failed does not take the timeline off the screen; the header says so.
          this.problem = result.message ?? "The session could not be read.";
        }
        this.remember(address);
        this.read([...this.stale(), ...this.unread()], cx);
        const who = agent && none ? `${none[1]} session` : "agent";
        this.message = none ? `No ${who} runs in this terminal.` : (result.message ?? this.message);
      }
      cx.notify();
    });
  }

  /**
   * @param {string | number} key
   * @param {boolean} fallback
   */
  isOpen(key, fallback) {
    return this.open.get(key) ?? fallback;
  }

  /**
   * @param {string | number} key
   * @param {boolean} open Whether it is open now.
   * @param {Cx} cx
   */
  toggle(key, open, cx) {
    this.open.set(key, !open);
    cx.notify();
  }

  /**
   * @param {boolean} open
   * @param {Cx} cx
   */
  all(open, cx) {
    for (const turn of this.data?.turns ?? []) this.open.set(turn.id, open);
    cx.notify();
  }

  /** @param {Cx} cx */
  older(cx) {
    this.limit += TURNS;
    this.last = 0;
    this.refresh(cx);
  }

  // Open or close a row that shows calls in full, reading what is not here yet.
  /**
   * @param {string | number} key
   * @param {boolean} open
   * @param {Call[]} calls
   * @param {Cx} cx
   */
  openCalls(key, open, calls, cx) {
    this.toggle(key, open, cx);
    if (!open) this.read(calls, cx);
  }

  // The newest subagent, opened.
  /** @param {Cx} cx */
  open_subagent(cx) {
    for (const turn of this.data?.turns ?? []) {
      const call =
        turn.calls.findLast((c) => c.kind === "agent" && c.done) ?? turn.calls.findLast((c) => c.kind === "agent");
      if (!call) continue;
      this.openAgent(turn, call, cx);
      return;
    }
  }

  // Open the subagent whose row was clicked in the sidebar, once the timeline has it.
  /** @param {Cx} cx */
  openWanted(cx) {
    const wanted = openCallOf(shared(OPEN_CALL_KEY), Date.now());
    if (!wanted || wanted.address !== this.terminal || wanted.at === this.openedAt || !this.data) return;
    for (const turn of this.data.turns) {
      // One that a subagent started is a call of that subagent's.
      const inside = (/** @type {Call} */ call) => call.agent?.calls.find((one) => one.id === wanted.call);
      const call = turn.calls.find((one) => one.id === wanted.call || inside(one));
      if (!call) continue;
      this.openedAt = wanted.at;
      const nested = inside(call);
      this.openAgent(turn, call, cx, nested);
      if (nested) this.openCalls(nested.id, false, [nested], cx);
      return;
    }
    if (this.busy) return;
    // What is shown may be from before it started; then it may be in a turn further back.
    if (this.last < wanted.at) this.refresh(cx);
    else if (this.data.turns.length < this.data.prompts) this.older(cx);
  }

  // A subagent opened, with the rest of its turn's tree closed around it, and brought into view: whoever asked
  // for it looked elsewhere.
  /**
   * @param {Turn} turn
   * @param {Call} call
   * @param {Cx} cx
   * @param {Call} [marked] the row to mark, when it is one inside the subagent
   */
  openAgent(turn, call, cx, marked = call) {
    for (const section of ["shell", "files", "look", "other"]) this.open.set(`${turn.id}:${section}`, false);
    this.reveal(turn, "agent", call, cx);
    this.marked = marked.id;
    cx.timer.after(MARKED_MS, (cx) => {
      if (this.marked === marked.id) {
        this.marked = null;
        this.bringing = null;
      }
      cx.notify();
    });
    this.bringing = { turn, call: marked.id };
    this.bringUp(turn, cx);
  }

  // Scrolls to a turn. Herdr scrolls no further than it must, so a turn taller than the panel shows its end after the
  // first time and its start, where the subagents are, after the second.
  /**
   * @param {Turn} turn
   * @param {Cx} cx
   */
  bringUp(turn, cx) {
    this.scrollTo(turn);
    cx.timer.after(FRAME_MS, (cx) => {
      this.scrollTo(turn);
      cx.notify();
    });
  }

  /** @param {Turn} turn */
  scrollTo(turn) {
    const index = (this.data?.turns ?? []).findIndex((one) => one.id === turn.id);
    if (index >= 0) this.scroll.scroll_to_item(index);
  }

  // Open the tree down to one call, from its segment in the strip.
  /**
   * @param {Turn} turn
   * @param {string} section
   * @param {Call} call
   * @param {Cx} cx
   */
  reveal(turn, section, call, cx) {
    this.open.set(turn.id, true);
    this.open.set(`${turn.id}:${section}`, true);
    if (call.kind === "edit" && !call.failed) {
      const file = turn.files.find((f) => f.calls.includes(call.id));
      if (file) {
        const cut = file.path.lastIndexOf("/");
        if (cut >= 0) this.open.set(`${turn.id}:dir:${file.path.slice(0, cut)}`, true);
        this.open.set(`${turn.id}:file:${file.path}`, true);
      }
    } else {
      this.open.set(call.id, true);
    }
    cx.notify();
    this.read([call], cx);
  }

  // Calls read while they ran, which have finished since.
  stale() {
    return (this.data?.turns ?? [])
      .flatMap((turn) => turn.calls)
      .flatMap((call) => [call, ...(call.agent?.calls ?? [])])
      .filter((call) => call.done && this.details.get(call.id)?.data?.done === false);
  }

  // Calls whose rows are open and of which nothing is here: what was read is let go when another terminal is looked
  // at, and the rows stay open.
  unread() {
    return (this.data?.turns ?? []).flatMap((turn) => {
      const files = turn.files.filter((file) => this.open.get(`${turn.id}:file:${file.path}`));
      const shown = new Set(files.flatMap((file) => file.calls));
      return turn.calls
        .flatMap((call) => [call, ...(call.agent?.calls ?? [])])
        .filter((call) => !this.details.has(call.id) && (this.open.get(call.id) || shown.has(call.id)));
    });
  }

  /**
   * @param {Call[]} calls
   * @param {Cx} cx
   */
  read(calls, cx) {
    const { session, program } = this.data ?? {};
    const wanted = calls.filter((call) => {
      const found = this.details.get(call.id);
      return !found || found.message || (call.done && found.data?.done === false);
    });
    if (!session || !wanted.length) return;
    for (const call of wanted) if (!this.details.has(call.id)) this.details.set(call.id, {});
    cx.spawn(async (cx) => {
      /** @type {import("./views/types.js").Answer<{ calls?: import("./views/types.js").CallDetail[] }>} */
      let result;
      try {
        result = answer(await panel().call({ program, id: session, call: wanted.map((call) => call.id) }));
      } catch (e) {
        result = { message: errorText(e) };
      }
      /** @type {Map<string, import("./views/types.js").CallDetail>} */
      const found = new Map((result.data?.calls ?? []).map((d) => [d.id, d]));
      for (const call of wanted) {
        const data = found.get(call.id);
        this.details.set(call.id, data ? { data } : { message: result.message ?? "Not in the transcript." });
      }
      // Until now there was not enough below the turn to scroll it up.
      const { bringing } = this;
      if (bringing && wanted.some((call) => call.id === bringing.call)) this.bringUp(bringing.turn, cx);
      cx.notify();
    });
  }

  /**
   * @param {string} key
   * @param {string} value
   * @param {Cx} cx
   */
  copy(key, value, cx) {
    cx.write_to_clipboard(value);
    this.copied = key;
    cx.notify();
    cx.timer.after(1500, (cx) => {
      if (this.copied === key) this.copied = null;
      cx.notify();
    });
  }

  /** @param {Call} call */
  view_call(call) {
    openOverlay({
      mod: "session-panel",
      props: { program: this.data.program, session: this.data.session, call: call.id, title: titleOf(call) },
      kind: "dialog",
      width: 1000,
      height: 720,
    });
  }

  /** @returns {boolean} whether the header shows how the session stands, which is the status bar's to show */
  standingShown() {
    const header = props()?.header;
    if (header === "short" || header === "whole") return header === "whole";
    return !hasView(layout(), "session-panel", "status");
  }

  /** @param {Cx} _cx */
  render(_cx) {
    const t = theme();
    if (this.window) return callWindowView(this.window, t);
    if (this.bar) return this.bar.render();
    return v_flex()
      .id("session-panel")
      .size_full()
      .min_h(0)
      .bg(t.surface)
      .text_size(SIZE.body)
      .text_color(t.foreground)
      .child(timelineView(this, t));
  }
}
