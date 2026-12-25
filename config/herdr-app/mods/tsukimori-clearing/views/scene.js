// The scene in the place of the sidebar and the terminals. By itself it is the clearing: every space a
// grove, every session a spirit doing what its agent does, and one click on a spirit puts its session in
// the panel on the right. As the festival it is a show for all sixteen creatures.

import { div, image } from "gpui-kit";
import { night, STAG_Y } from "../core/festival.js";
import { arrange, groves, tally } from "../core/meadow.js";
import { listen, stagCalled } from "../flows/commands.js";
import { isSeen, MODE_KEY, toggle } from "../flows/toggle.js";
import { clearing } from "./clearing.js";
import { brush, fitPixel, HIGH, WIDE } from "./draw.js";
import { festival } from "./festival.js";
import { lookOf } from "./look.js";
import { Stag } from "./stag.js";

/** @import { Grove, Session } from "../core/meadow.js" */
/** @import { Host } from "../flows/host-type.js" */
/** @import { Brush } from "./draw.js" */

const MOON = { x: 530, y: 141, size: 82 };
/** @type {readonly (readonly [number, number])[]} */
const FIREFLIES = [
  [214, 330],
  [268, 300],
  [322, 356],
  [390, 318],
  [452, 340],
  [610, 352],
  [654, 322],
  [572, 330],
  [240, 410],
  [500, 420],
  [350, 296],
  [690, 380],
];
/** @type {readonly (readonly [number, number])[]} */
const STARS = [
  [232, 60],
  [300, 92],
  [362, 48],
  [418, 78],
  [462, 40],
  [640, 128],
  [330, 120],
];

export class SceneView {
  /** @param {Host} host */
  constructor(host) {
    this.host = host;
    this.size = { width: 1400, height: 900 }; // in the window's px, until the first report
    this.second = 0;
    this.calls = 0;
    this.mode = this.isFestival();
    /** @type {Set<string> | null} */
    this.finished = null; // who was done at the last look
  }

  /**
   * @param {unknown} _props
   * @param {import("gpui-kit").AsyncContext} cx
   */
  init(_props, cx) {
    this.stag = cx.new(Stag, this.call());
    if (this.host.checking()) return;
    cx.timer.every(1000, (cx) => {
      if (this.step()) cx.notify();
    });
    cx.spawn((cx) => listen(this.host, () => cx.notify()));
  }

  isFestival() {
    return this.host.shared(MODE_KEY) === "festival";
  }

  /** Once a second, and nothing at all while hidden. @returns {boolean} whether to draw again */
  step() {
    if (!isSeen(this.host)) return false;
    const festive = this.isFestival();
    if (festive !== this.mode) {
      // The other scene starts from its beginning, on a meadow without flowers.
      this.mode = festive;
      this.second = 0;
      this.calls = 0;
      this.stag?.set_props(this.call());
    }
    if (stagCalled()) this.callStag();
    if (festive) {
      const { act } = night(this.second);
      this.second += 1;
      if (act !== "stag" && night(this.second).act === "stag") this.callStag();
      return true;
    }
    // He passes when somebody has finished their work.
    const done = this.host.agents().filter((agent) => agent.status === "done");
    if (this.finished !== null && done.some((agent) => !this.finished?.has(agent.address))) this.callStag();
    this.finished = new Set(done.map((agent) => agent.address));
    return false;
  }

  /** The part of the landscape that shows, in its own pixels. */
  edges() {
    const half = Math.min(WIDE / 2, this.size.width / this.pixel() / 2);
    return { left: Math.floor(WIDE / 2 - half), right: Math.ceil(WIDE / 2 + half) };
  }

  pixel() {
    return fitPixel(this.size.width, this.size.height);
  }

  /** What the stag is told. */
  call() {
    // In the clearing he passes behind everybody, in the festival among them.
    const y = this.mode ? STAG_Y : STAG_Y - 30;
    return { host: this.host, pixel: this.pixel(), call: this.calls, ...this.edges(), y };
  }

  callStag() {
    this.calls += 1;
    this.stag?.set_props(this.call());
  }

  /**
   * Puts a session in the right panel, and with a double click goes to its terminal.
   * @param {Session} session
   * @param {number} clicks
   */
  open(session, clicks) {
    if (clicks > 1) toggle(this.host, false);
    this.host.run("space.select", { id: session.space });
    this.host.run("tab.select", { id: session.tab });
    this.host.run("pane.focus", { pane: session.pane });
  }

  /**
   * @param {string} id
   * @param {string} label
   * @param {string} tip
   * @param {boolean} on
   * @param {() => void} act
   */
  button(id, label, tip, on, act) {
    const look = lookOf(this.host.look().dark);
    return div()
      .id(id)
      .px(10)
      .h(24)
      .flex()
      .items_center()
      .rounded(6)
      .cursor_pointer()
      .text_color(on ? look.text : look.dim)
      .when(on, (el) => el.bg(look.line))
      .hover((s) => s.text_color(look.text))
      .tooltip(tip)
      .on_click((_event, cx) => {
        act();
        cx.notify();
      })
      .child(label);
  }

  /** Who stands where in what shows of the meadow. @param {readonly Grove[]} all */
  stand(all) {
    const { left, right } = this.edges();
    return arrange(all, Math.max(20, left + 12), Math.min(780, right - 12));
  }

  /** @param {readonly Grove[]} all @param {readonly Session[]} hidden who has no place in the meadow */
  bar(all, hidden) {
    const { host } = this;
    const look = lookOf(host.look().dark);
    const festive = this.isFestival();
    const count = tally(all);
    const line = () => div().w(1).h(16).mx(4).bg(look.line);
    /** @type {[number, string, string][]} */
    const said = [
      [count.blocked, count.blocked === 1 ? "needs you" : "need you", look.alarm],
      [count.working, "at work", look.dim],
      [count.done, "done", look.dim],
      [count.idle, "asleep", look.dim],
    ];
    const show = (/** @type {string} */ mode) => () => host.setShared(MODE_KEY, mode);
    return div()
      .id("clearing-bar")
      .absolute()
      .bottom(8)
      .left(0)
      .right(0)
      .flex()
      .justify_center()
      .child(
        div()
          .flex()
          .items_center()
          .gap(4)
          .p(4)
          .rounded(10)
          .border_1()
          .border_color(look.line)
          .bg(look.panel)
          .opacity(0.94)
          .text_size(12)
          .child(this.button("mode-clearing", "Clearing", "Your sessions, as they are now", !festive, show("clearing")))
          .child(
            this.button("mode-festival", "Festival", "All sixteen creatures under the moon", festive, show("festival")),
          )
          .child(line())
          .children(
            said
              .filter(([n]) => n > 0)
              .map(([n, word, colour]) =>
                div()
                  .px(5)
                  .text_color(/** @type {`#${string}`} */ (colour))
                  .child(`${n} ${word}`),
              ),
          )
          .when(hidden.length > 0 && !festive, (el) =>
            el.child(
              div()
                .id("no-room")
                .px(5)
                .text_color(look.text)
                .tooltip(
                  ["No room for these here. The sidebar has them all.", ...hidden.map((one) => one.name)].join("\n"),
                )
                .child(`${hidden.length} not shown`),
            ),
          )
          .child(line())
          .child(
            this.button("back", "Back to work", "Show the sidebar and the terminals", false, () => toggle(host, false)),
          ),
      );
  }

  /** @param {Brush} paint @param {ReturnType<typeof arrange>} stand */
  things(paint, stand) {
    const { host, stag } = this;
    const { dark } = host.look();
    const edges = this.edges();
    const he = stag === undefined ? [] : [stag];
    if (this.isFestival()) {
      const { behind, before } = festival(this.second, WIDE / 2 - edges.left, paint, dark);
      return [...behind, ...he, ...before];
    }
    const look = lookOf(dark);
    const go = (/** @type {string} */ id) => host.run("space.select", { id });
    return [...he, ...clearing({ stand, paint, look, go, open: (one, clicks) => this.open(one, clicks) })];
  }

  render() {
    const { host } = this;
    const { dark, zoom } = host.look();
    const pixel = this.pixel();
    const paint = brush(pixel, { dark, zoom });
    const { px, box, sprite } = paint;
    const all = groves({
      agents: host.agents(),
      spaces: host.spaces(),
      terminals: host.terminals(),
      published: host.shared("tsukimori.subagents"),
      models: host.shared("tsukimori.agent-models"),
      questions: host.shared("tsukimori.questions"),
    });
    const stand = this.stand(all);
    // The lower edge and the middle stay where they are, on even px, which are whole pixels of the screen.
    const left = (Math.round((this.size.width - WIDE * pixel) / 4) * 2) / zoom;
    const top = (Math.round((this.size.height - HIGH * pixel) / 2) * 2) / zoom;
    const picture = `mods/tsukimori-clearing/pictures/clearing-${dark ? "dark" : "light"}.png`;
    const moon = box("moon", MOON.x, MOON.y, MOON.size, MOON.size)
      .cursor_pointer()
      .tooltip("Call the stag")
      .on_click(() => this.callStag());
    return div()
      .id("clearing")
      .size_full()
      .relative()
      .overflow_hidden()
      .bg(lookOf(dark).beyond)
      .on_size_change((size, cx) => {
        this.size = { width: size.width, height: size.height };
        this.stag?.set_props(this.call());
        cx.notify();
      })
      .child(
        div()
          .id("stage")
          .absolute()
          .left(left)
          .top(top)
          .w(px(WIDE))
          .h(px(HIGH))
          .child(image(picture).absolute().left(0).top(0).w(px(WIDE)).h(px(HIGH)))
          .children((dark ? STARS : []).map(([x, y], i) => sprite(`star-${i}`, "star", x, y, { ms: 600 })))
          .child(moon)
          .children(FIREFLIES.map(([x, y], i) => sprite(`firefly-${i}`, "firefly", x, y, { ms: 450 })))
          .children(this.things(paint, stand)),
      )
      .child(this.bar(all, stand.hidden));
  }
}
