// The bar across the bottom: on the left how the focused session stands (branch, toolchains, model, context,
// cache), on the right the account (who needs you, the limits). It shows what was last known for a terminal at once and
// reads again behind it, no more often than the panel reads.

import { h_flex } from "gpui-base";
import { div, image, svg } from "gpui-kit";
import {
  agents,
  checking,
  focused,
  panes,
  props,
  run,
  setShared,
  settings,
  shared,
  spaces,
  terminals,
  theme,
  window,
} from "herdr";
import { nextWaiting, waitingAgents } from "../core/need-you.js";
import { fitBar, withModel } from "../core/status-bar.js";
import { DESK_KEY, deskTotal } from "../shared/desk-count.js";
import { isLostRead, nextPollDelay, POLL_MIN_MS } from "../shared/polling.js";
import { SIZE } from "../shared/type-scale.js";
import { monoFont } from "./glyphs.js";
import { cachePill, contextPill, gitPill, limitWindow, modelPill, pill, timeLeft, toolchainsPill } from "./pills.js";
import { errorText, panel, whole } from "./ui.js";

/** @typedef {import("gpui-kit").Context} Cx */
/** @typedef {import("./types.js").Theme} Theme */
/** @typedef {import("../core/status-bar.js").Standing} Standing */
/** @typedef {import("../core/limits.js").ProgramLimits} ProgramLimits */

const CHECK_MS = 500; // how often to look for a changed focus, which is cheap
const MODELS_MS = 5_000; // how often to ask what the other programs' agents run on; most times nothing is read
const SEEN_TERMINALS = 16; // how many terminals' last facts are kept for coming back to
const FULL_WIDTH = 1200; // what the bar is taken to be until it has told its size
const LOCAL_TERMINAL = /^t[0-9a-z]+$/;
const MODELS_KEY = "tsukimori.agent-models"; // written by herdr-sessions
const OTHER_MODELS_KEY = "tsukimori.other-models"; // written here, read by herdr-sessions, which adds them to its own
const QUESTIONS_KEY = "tsukimori.questions"; // written by herdr-sessions
const ORDER_KEY = "tsukimori-sidebar.agent-order"; // written by tsukimori-sidebar

export class StatusBar {
  /** @param {import("gpui-kit").AsyncContext} cx */
  constructor(cx) {
    /** @type {string | null} the terminal last looked at */
    this.address = null;
    /** @type {Map<string, Standing>} by terminal, the newest last */
    this.seen = new Map();
    /** @type {ProgramLimits[]} */
    this.limits = [];
    this.width = FULL_WIDTH;
    this.last = 0;
    this.every = POLL_MIN_MS;
    this.busySince = 0; // when the read in flight began, 0 when none is
    this.readId = 0;
    this.modelsAt = 0; // when the other programs' models were last asked for
    this.modelsSince = 0; // when the asking in flight began, 0 when none is
    /** @type {string | null} where the last press on "need you" went */
    this.visited = null;
    /** @type {string | null} why the last read failed */
    this.problem = null;
    if (checking()) return;
    cx.timer.every(CHECK_MS, (cx) => this.tick(cx));
    this.tick(cx);
  }

  /** @param {Cx} cx */
  tick(cx) {
    if (window()?.visible === false) return;
    const address = focused()?.terminal ?? null;
    if (address !== this.address) {
      this.address = address;
      this.last = 0;
      this.every = POLL_MIN_MS;
      this.busySince = 0;
      this.readId += 1; // what is being read is the other terminal's
      cx.notify();
    }
    if (isLostRead(this.busySince, Date.now())) {
      this.busySince = 0;
      this.readId += 1;
    }
    if (this.busySince === 0 && Date.now() - this.last >= this.every) this.refresh(cx);
    if (isLostRead(this.modelsSince, Date.now())) this.modelsSince = 0;
    if (this.modelsSince === 0 && Date.now() - this.modelsAt >= MODELS_MS) this.publishModels(cx);
  }

  /**
   * Tells herdr-sessions what the agents of the other programs on this computer run on. Setting a shared value
   * draws every mod again, so only a change is told.
   * @param {Cx} cx
   */
  publishModels(cx) {
    const pids = new Map(terminals().map((one) => [one.address, one]));
    const others = agents().flatMap(({ address, program, title, seq }) => {
      const terminal = pids.get(address);
      if (!terminal?.pid || !program || program.key === "claude" || !LOCAL_TERMINAL.test(address)) return [];
      return [{ address, program: program.key, pid: terminal.pid, folder: terminal.cwd ?? null, title, seq }];
    });
    const asked = Date.now();
    this.modelsAt = asked;
    this.modelsSince = asked;
    cx.spawn(async () => {
      try {
        const models = await panel().models(others);
        if (JSON.stringify(models) !== JSON.stringify(shared(OTHER_MODELS_KEY) ?? {}))
          setShared(OTHER_MODELS_KEY, models);
      } catch (error) {
        console.warn(`session-panel: models: ${errorText(error)}`);
      }
      if (this.modelsSince === asked) this.modelsSince = 0;
    });
  }

  /** @param {Cx} cx */
  refresh(cx) {
    const address = this.address;
    const local = address !== null && LOCAL_TERMINAL.test(address);
    const agent = agents().find((one) => one.address === address);
    const terminal = local ? terminals().find((t) => t.address === address) : undefined;
    const folder = local ? (focused()?.cwd ?? terminal?.cwd ?? null) : null;
    const running = agents().flatMap((one) => (one.program ? [one.program.key] : []));
    const askAntigravity = props()?.askAntigravity !== false;
    this.last = Date.now();
    this.busySince = this.last;
    const readId = ++this.readId;
    cx.spawn(async (cx) => {
      /** @type {Awaited<ReturnType<ReturnType<typeof panel>["status"]>>} */
      let result;
      try {
        result = await panel().status({
          pid: terminal?.pid,
          program: agent?.program?.key,
          folder,
          title: agent?.title,
          running,
          askAntigravity,
        });
      } catch (error) {
        result = { error: errorText(error) };
      }
      if (readId !== this.readId) return;
      this.busySince = 0;
      if ("error" in result) {
        // What was last known stays; the tooltip of the bar says why it is old.
        this.problem = result.error;
        this.every = nextPollDelay(this.every, false);
      } else {
        this.problem = null;
        const before = JSON.stringify([this.seen.get(address ?? ""), this.limits]);
        this.every = nextPollDelay(this.every, before !== JSON.stringify([result.standing, result.limits]));
        this.limits = result.limits;
        if (address !== null) this.remember(address, result.standing);
      }
      cx.notify();
    });
  }

  /**
   * @param {string} address
   * @param {Standing} standing
   */
  remember(address, standing) {
    this.seen.delete(address);
    this.seen.set(address, standing);
    for (const oldest of this.seen.keys()) {
      if (this.seen.size <= SEEN_TERMINALS) break;
      this.seen.delete(oldest);
    }
  }

  /**
   * What is known of the focused terminal now: what was last read for it, the model herdr-sessions names
   * where nothing saved did, and for a terminal on another machine what Herdr itself says.
   * @returns {{ machine: string | null, standing: Standing }}
   */
  focusedStanding() {
    const front = focused();
    const address = front?.terminal ?? null;
    if (address === null) return { machine: null, standing: {} };
    const agent = agents().find((one) => one.address === address);
    let standing = this.seen.get(address) ?? {};
    let machine = null;
    if (!LOCAL_TERMINAL.test(address)) {
      machine = address.slice(0, Math.max(0, address.lastIndexOf("/"))) || address;
      const branch =
        panes().find((pane) => pane.terminal === address)?.branch ?? spaces().find((space) => space.active)?.branch;
      standing = branch ? { branch } : {};
    }
    // Without an agent there is no session to say anything of but its folder's branch.
    if (!agent) {
      const { model: _m, effort: _e, fast: _f, context: _c, context_used: _u, cache_expires: _x, ...rest } = standing;
      return { machine, standing: rest };
    }
    const models = /** @type {Record<string, unknown> | null} */ (shared(MODELS_KEY));
    return { machine, standing: withModel(standing, models?.[address]) };
  }

  /** @returns {ProgramLimits[]} those of the focused terminal's program first, which a narrow bar keeps longest */
  orderedLimits() {
    const key = agents().find((one) => one.address === focused()?.terminal)?.program?.key;
    return [...this.limits].sort((a, b) => Number(b.key === key) - Number(a.key === key));
  }

  /** @returns {import("herdr").AgentInfo[]} the sessions that wait for the user, in the order a press visits them */
  waiting() {
    return waitingAgents(agents(), shared(QUESTIONS_KEY), shared(ORDER_KEY));
  }

  /** @param {Cx} cx */
  goToNext(cx) {
    const next = nextWaiting(this.waiting(), focused()?.terminal ?? null, this.visited);
    if (!next) return;
    this.visited = next.address;
    run("space.select", { id: next.space });
    run("tab.select", { id: next.tab });
    run("pane.focus", { pane: next.pane });
    cx.notify();
  }

  render() {
    const t = theme();
    const { machine, standing: f } = this.focusedStanding();
    const waiting = this.waiting();
    const limits = this.orderedLimits();
    const need = waiting.length === 0 ? null : `${waiting.length} ${waiting.length === 1 ? "needs" : "need"} you`;
    const questions = deskTotal(shared(DESK_KEY)) ?? 0;
    const desk = questions === 0 ? null : `✉ ${questions}`;
    const changes = [
      f.ahead ? `↑${f.ahead}` : "",
      f.behind ? `↓${f.behind}` : "",
      f.dirty ? `●${f.dirty}` : "",
      f.added ? `+${f.added}` : "",
      f.removed ? `−${f.removed}` : "",
    ].filter(Boolean);
    const shown = fitBar(this.width, {
      machine: machine ?? undefined,
      branch: f.branch,
      changes: changes.map((change) => change.length),
      tools: [f.python, f.node, f.rust, f.go].flatMap((version) => (version ? [version] : [])),
      model: f.model,
      effort: f.effort,
      fast: f.fast,
      context: f.context ? whole(f.context) : undefined,
      cache: f.cache_expires ? timeLeft(f.cache_expires) : undefined,
      need: need ?? undefined,
      desk: desk ?? undefined,
      limits: limits.map((program) => program.windows.map((window) => timeLeft(window.resets))),
    });

    const session = h_flex().id("sb-session").flex_1().min_w(0).gap(6).items_center().overflow_hidden();
    if (machine !== null)
      session.child(
        pill(t, "st-machine")
          .flex_shrink(1)
          .min_w(0)
          .tooltip(`This terminal is on ${machine}`)
          .child(div().min_w(0).truncate().child(machine)),
      );
    for (const box of [
      gitPill(t, f, { changes: shown.changes, shrink: true }),
      shown.tools ? toolchainsPill(t, f) : null,
      shown.model ? modelPill(t, f, { effort: shown.effort }) : null,
      shown.context ? contextPill(t, f) : null,
      shown.cache ? cachePill(t, f) : null,
    ])
      if (box) session.child(box);

    const account = h_flex().id("sb-account").flex_none().gap(6).items_center();
    if (need !== null && shown.need)
      account.child(
        pill(t, "st-need")
          .cursor_pointer()
          .tooltip(`Go to the next: ${waiting.map((agent) => agent.tab_name || agent.title).join(", ")}`)
          .text_color(t.blocked)
          .hover((s) => s.bg(t.hover))
          .on_click((_e, cx) => this.goToNext(cx))
          .child(need),
      );
    if (desk !== null && shown.desk)
      account.child(
        pill(t, "st-desk")
          .cursor_pointer()
          .tooltip(`Crowley: ${questions} to decide`)
          .bg(t.blocked)
          .text_color(t.chrome)
          .on_click(() => run("tsukimori-clearing.decide"))
          .child(desk),
      );
    if (shown.limits)
      for (const program of shown.others ? this.limits : limits.slice(0, 1))
        account.child(programPill(t, program, shown.resets && (shown.otherResets || program === limits[0])));

    const bar = h_flex()
      .id("status-bar")
      .size_full()
      .px(10)
      .gap(12)
      .items_center()
      .overflow_hidden()
      .bg(t.chrome)
      .border_t(1)
      .border_color(t.border)
      .font_family(monoFont())
      .text_size(SIZE.small)
      .text_color(t.foreground)
      .on_size_change((size, cx) => {
        const width = size.width / Number(settings().zoom || 1);
        if (Math.abs(width - this.width) < 1) return;
        this.width = width;
        cx.notify();
      })
      .child(session)
      .child(account);
    if (this.problem !== null) bar.tooltip(`The status could not be read: ${this.problem}`);
    return bar;
  }
}

/**
 * A program's limits: its logo, then a window each.
 * @param {Theme} t
 * @param {ProgramLimits} program
 * @param {boolean} resets whether the time to each reset is drawn
 */
function programPill(t, program, resets) {
  const logo = program.tint ? svg(program.icon).text_color(t.foreground) : image(program.icon);
  const box = pill(t, `limits-${program.key}`).child(logo.size(12).flex_none());
  const { name: whose, said } = program;
  for (const window of program.windows)
    box.child(limitWindow(t, { key: `${program.key}-${window.name}`, ...window }, { resets, whose, said }));
  return box;
}
