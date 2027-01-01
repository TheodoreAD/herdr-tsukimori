// The scene in the place of the sidebar and the terminals. By itself it is the clearing: every space a
// grove, every session a spirit doing what its agent does, and one click on a spirit puts its session in
// the panel on the right. As the festival it is a show for all sixteen creatures.

import { div, image } from "gpui-kit";
import { night, STAG_Y } from "../core/festival.js";
import { arrange, groves, tally } from "../core/meadow.js";
import { hasRoom, readTenants, seat, settle } from "../core/places.js";
import { entries, following, putOffIds, withPutOff } from "../core/queue.js";
import { decisions, listen, openDecisions, stagCalled } from "../flows/commands.js";
import { isSeen, MODE_KEY, toggle } from "../flows/toggle.js";
import { DESK_KEY, deskTotal } from "../shared/desk-count.js";
import { SIZE } from "../shared/type-scale.js";
import { clearing } from "./clearing.js";
import { brush, fitPixel, HIGH, WIDE } from "./draw.js";
import { festival } from "./festival.js";
import { lookOf } from "./look.js";
import { gathering } from "./places.js";
import { questionPaper } from "./question.js";
import { Stag } from "./stag.js";

/** @import { Grove, Session } from "../core/meadow.js" */
/** @import { Entry } from "../core/queue.js" */
/** @import { Host } from "../flows/host-type.js" */
/** @import { Brush, Element } from "./draw.js" */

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

/** @param {unknown} desk the shared counts */
const decideLabel = (desk) => {
  const waiting = deskTotal(desk) ?? 0;
  return waiting === 0 ? "Decide  D" : `Decide  ✉ ${waiting}  D`;
};
const PLACES_KEY = "tsukimori-clearing.places"; // which project lives where
const PUT_OFF_KEY = "tsukimori-clearing.put-off"; // ids of questions
const AGAIN_MS = 600; // no second session closes sooner: a double click must not close the next one
const SETTLED_MS = 80; // until Herdr has moved the keyboard, after a command that does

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
    this.shown = false; // at the last look
    this.opened = false; // since the last second: whether the decision page is there is looked up once a visit
    /** @type {string | null} */
    this.chosen = null; // the key of what is on the sheet of paper
    /** @type {Set<string>} */
    this.dialogsOff = new Set(); // put off until the scene opens again: a dialog has no id to know the next one by
    this.enter = false; // whether Enter went down here
    /** @type {string | null} */
    this.toured = null; // the last session that "to close" showed
    this.closedAt = Number.NEGATIVE_INFINITY;
    this.minute = 0; // of the ages that were drawn
    /** @type {Map<string, number>} */
    this.taken = new Map(); // which seat each session has
  }

  /**
   * @param {unknown} _props
   * @param {import("gpui-kit").AsyncContext} cx
   */
  init(_props, cx) {
    this.stag = cx.new(Stag, this.call());
    this.handle = cx.focus_handle();
    if (this.host.checking()) return;
    this.later = (/** @type {number} */ ms, /** @type {() => void} */ act) => {
      cx.timer.after(ms, act);
    };
    cx.timer.every(1000, (cx) => {
      if (this.step()) cx.notify();
      if (!this.opened) return;
      this.opened = false;
      cx.spawn(async (cx) => {
        await decisions(this.host).look();
        cx.notify();
      });
    });
    cx.spawn((cx) =>
      listen(this.host, () => {
        this.look();
        cx.notify();
      }),
    );
  }

  isFestival() {
    return this.host.shared(MODE_KEY) === "festival";
  }

  /** Whether the scene shows. When it has just opened it takes the keyboard, and what was put off for the visit is back. */
  look() {
    const shown = isSeen(this.host);
    if (shown && !this.shown) {
      this.chosen = null;
      this.dialogsOff.clear();
      this.handle?.focus();
      this.opened = true;
    }
    this.shown = shown;
    return shown;
  }

  /** Once a second, and nothing at all while hidden. @returns {boolean} whether to draw again */
  step() {
    if (!this.look()) return false;
    const festive = this.isFestival();
    if (festive !== this.mode) {
      // The other scene starts from its beginning, on a meadow without flowers.
      this.mode = festive;
      this.second = 0;
      this.calls = 0;
      this.stag?.set_props(this.call());
    }
    if (stagCalled()) this.callStag();
    if (!festive) this.remember();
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
    const minute = Math.floor(this.host.now() / 60_000);
    const older = minute !== this.minute;
    this.minute = minute;
    return older;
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
    if (clicks > 1) return;
    // Those commands take the keyboard from the scene, to a terminal behind it. The scene takes it back, so that
    // its keys go on working and none can answer a dialog nobody sees.
    this.handle?.focus();
    this.later?.(SETTLED_MS, () => {
      if (isSeen(this.host)) this.handle?.focus();
    });
  }

  groves() {
    const { host } = this;
    return groves({
      agents: host.agents(),
      spaces: host.spaces(),
      terminals: host.terminals(),
      published: host.shared("tsukimori.subagents"),
      models: host.shared("tsukimori.agent-models"),
      questions: host.shared("tsukimori.questions"),
      unsaved: host.shared("tsukimori.unsaved"),
      drivers: host.shared("tsukimori.drivers"),
    });
  }

  /** What waits and was not put off. @param {readonly Grove[]} all @returns {Entry[]} */
  waiting(all) {
    const every = entries(all, this.host.shared("tsukimori.questions"));
    const dialogs = new Set(every.filter((one) => one.dialog).map((one) => one.key));
    for (const key of this.dialogsOff) if (!dialogs.has(key)) this.dialogsOff.delete(key); // answered: the next is new
    const off = new Set([...putOffIds(this.host.shared(PUT_OFF_KEY)), ...this.dialogsOff]);
    return every.filter((one) => !off.has(one.key));
  }

  /** @param {1 | -1} [step] */
  choose(step = 1) {
    this.chosen = following(this.waiting(this.groves()), this.chosen, step)?.key ?? null;
  }

  /** What is on the sheet. */
  entry() {
    return this.waiting(this.groves()).find((one) => one.key === this.chosen) ?? null;
  }

  /** To the terminal that asks, where the answer goes. */
  answer() {
    const entry = this.entry();
    if (entry !== null) this.open(entry.session, 2);
  }

  /** Not now: no lantern for it, and on to the next. */
  putOff() {
    const entry = this.entry();
    if (entry === null) return;
    const next = following(this.waiting(this.groves()), entry.key);
    if (entry.dialog) this.dialogsOff.add(entry.key);
    else this.host.setShared(PUT_OFF_KEY, withPutOff(this.host.shared(PUT_OFF_KEY), entry.key));
    this.chosen = next === null || next.key === entry.key ? null : next.key;
  }

  /** Shows the next session that is safe to close in the panel on the right. Closing it is the person's. */
  tour() {
    const safe = this.groves().flatMap((grove) => grove.sessions.filter((one) => one.keeps?.length === 0));
    const next = safe[(safe.findIndex((one) => one.address === this.toured) + 1) % safe.length];
    if (next === undefined) return;
    this.toured = next.address;
    this.open(next, 1);
  }

  /**
   * Closes a session that is safe to close, as it is now and not as it was when it was drawn.
   * @param {string | null} address
   * @returns {boolean}
   */
  close(address) {
    const now = this.host.now();
    if (now - this.closedAt < AGAIN_MS) return false;
    const one = this.groves()
      .flatMap((grove) => grove.sessions)
      .find((session) => session.address === address);
    if (one?.keeps?.length !== 0) return false;
    this.closedAt = now;
    this.host.run("pane.close", { pane: one.pane });
    // Herdr gives the keyboard to another terminal then, which nobody sees.
    this.later?.(SETTLED_MS, () => {
      if (isSeen(this.host)) this.handle?.focus();
    });
    return true;
  }

  /** Closes the one that C showed, and shows the next. */
  closeShown() {
    const safe = this.groves().flatMap((grove) => grove.sessions.filter((one) => one.keeps?.length === 0));
    const at = safe.findIndex((one) => one.address === this.toured);
    if (at < 0 || !this.close(this.toured)) return;
    const next = safe.length > 1 ? safe[(at + 1) % safe.length] : undefined;
    this.toured = next?.address ?? null;
    if (next !== undefined) this.open(next, 1);
  }

  bringBack() {
    this.dialogsOff.clear();
    this.host.setShared(PUT_OFF_KEY, []);
  }

  /** @param {import("gpui-kit").KeyEvent} event */
  pressed({ key, modifiers, is_held: held }) {
    this.enter = key === "enter" && held !== true;
    if (held === true || modifiers.control || modifiers.alt || modifiers.platform) return;
    if (key === "escape") {
      if (this.chosen === null) toggle(this.host, false);
      else this.chosen = null;
      return;
    }
    if (key === "d") openDecisions(this.host);
    if (this.isFestival()) return;
    if (key === "n" || key === "right") this.choose(1);
    if (key === "left") this.choose(-1);
    if (key === "l") this.putOff();
    if (key === "c") this.tour();
    if (key === "x") this.closeShown();
  }

  /**
   * Enter counts when it is let go: it takes the keyboard to a terminal, and a key still held down there would
   * answer the dialog that waits in it.
   * @param {import("gpui-kit").KeyEvent} event
   */
  released({ key }) {
    if (key !== "enter" || !this.enter) return;
    this.enter = false;
    if (!this.isFestival()) this.answer();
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

  /** Which project lives where, as it was remembered and with who came since. @param {readonly Grove[]} all */
  homes(all) {
    return settle(all, readTenants(this.host.shared(PLACES_KEY)), this.host.now());
  }

  /** Keeps it for the next time, when somebody is new. */
  remember() {
    const kept = readTenants(this.host.shared(PLACES_KEY));
    const { tenants } = settle(this.groves(), kept, this.host.now());
    if (tenants !== kept) this.host.setShared(PLACES_KEY, tenants);
  }

  /** Whether each project has a place of its own in the picture. A smaller window has rows. */
  hasPlaces() {
    const pixel = this.pixel();
    const top = HIGH - this.size.height / pixel;
    return !this.isFestival() && hasRoom({ ...this.edges(), top, pixel, zoom: this.host.look().zoom });
  }

  /** Who stands where in what shows of the meadow. @param {readonly Grove[]} all */
  stand(all) {
    const { left, right } = this.edges();
    return arrange(all, Math.max(20, left + 12), Math.min(780, right - 12));
  }

  /** The question that was chosen, in the sky, where it covers nobody. @param {readonly Entry[]} open @returns {Element[]} */
  sheet(open) {
    const at = this.isFestival() ? -1 : open.findIndex((one) => one.key === this.chosen);
    const entry = open[at];
    if (entry === undefined) return [];
    const paper = questionPaper({
      entry,
      place: `${at + 1} of ${open.length}`,
      now: this.host.now(),
      room: this.size.width,
      look: lookOf(this.host.look().dark),
      buttons: [
        { id: "question-open", label: "Answer there  Enter", act: () => this.answer() },
        { id: "question-later", label: "Later  L", act: () => this.putOff() },
        { id: "question-next", label: "Next  N", act: () => this.choose() },
      ],
    });
    return [div().id("sheet").absolute().top(12).left(0).right(0).flex().justify_center().child(paper)];
  }

  /**
   * @param {readonly Grove[]} all
   * @param {readonly Session[]} hidden who has no place in the meadow
   * @param {readonly Entry[]} open what waits
   */
  bar(all, hidden, open) {
    const { host } = this;
    const look = lookOf(host.look().dark);
    const festive = this.isFestival();
    const count = tally(all, new Set(open.map((one) => one.session.address)));
    const line = () => div().w(1).h(16).mx(4).bg(look.line);
    /** @type {[number, string, string][]} */
    const said = [
      [count.working, "at work", look.dim],
      [count.done, "to read", look.dim],
      [count.idle, "asleep", look.dim],
    ];
    const show = (/** @type {string} */ mode) => () => host.setShared(MODE_KEY, mode);
    const next = "Show the next one that waits: N";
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
          .text_size(SIZE.body)
          .child(this.button("mode-clearing", "Clearing", "Your sessions, as they are now", !festive, show("clearing")))
          .child(
            this.button("mode-festival", "Festival", "All sixteen creatures under the moon", festive, show("festival")),
          )
          .child(line())
          .when(count.blocked > 0, (el) =>
            el.child(
              this.button(
                "need-you",
                `${count.blocked} ${count.blocked === 1 ? "needs" : "need"} you`,
                next,
                false,
                () => this.choose(),
              ).text_color(look.alarm),
            ),
          )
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
          .when(count.safe > 0, (el) =>
            el.child(
              this.button(
                "safe",
                `${count.safe} to close  C`,
                "Finished, and all their work is saved. C shows them on the right one by one, X closes the one shown",
                false,
                () => this.tour(),
              ),
            ),
          )
          .when(count.later > 0, (el) =>
            el.child(
              this.button("put-off", `${count.later} for later`, "What you put off. Click to have it back", false, () =>
                this.bringBack(),
              ),
            ),
          )
          .when(hidden.length > 0 && !festive, (el) =>
            el.child(
              div()
                .id("no-room")
                .px(5)
                .text_color(look.text)
                .tooltip(
                  [
                    "No room for these here. The sidebar has them all.",
                    ...hidden.map((one) => `${one.name}, in ${one.home}`),
                  ].join("\n"),
                )
                .child(`${hidden.length} not shown`),
            ),
          )
          .when(decisions(host).isThere(), (el) =>
            el
              .child(line())
              .child(
                this.button(
                  "decide",
                  decideLabel(host.shared(DESK_KEY)),
                  "Open the decision page, or bring it forward",
                  false,
                  () => openDecisions(host),
                ),
              ),
          )
          .child(line())
          .child(
            this.button("back", "Back to work", "Show the sidebar and the terminals", false, () => toggle(host, false)),
          ),
      );
  }

  /**
   * Everybody, at a place for each project or in rows, and who found no room.
   * @param {readonly Grove[]} all
   * @returns {{ rows: ReturnType<typeof arrange> | null, places: ReturnType<typeof seat> | null, hidden: Session[] }}
   */
  company(all) {
    if (!this.hasPlaces()) {
      const rows = this.stand(all);
      return { rows, places: null, hidden: rows.hidden };
    }
    const { homes, without } = this.homes(all);
    const places = seat(homes, this.taken);
    this.taken = places.taken;
    return {
      rows: null,
      places,
      hidden: [...places.boards.flatMap((board) => board.more), ...without.flatMap((grove) => grove.sessions)],
    };
  }

  /** @param {Brush} paint @param {ReturnType<SceneView["company"]>} company @param {readonly Entry[]} waiting */
  things(paint, { rows, places }, waiting) {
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
    const needing = new Set(waiting.map((one) => one.session.address));
    const chosen = waiting.find((one) => one.key === this.chosen)?.session.address ?? null;
    const open = (/** @type {Session} */ one, /** @type {number} */ clicks) => this.open(one, clicks);
    const scene = { paint, look, needing, chosen, go, open };
    if (places !== null)
      return [
        ...he,
        ...gathering({
          ...scene,
          ...places,
          dark,
          now: host.now(),
          toured: this.toured,
          close: (one, clicks) => {
            if (clicks === 1) this.close(one.address);
          },
        }),
      ];
    return rows === null ? he : [...he, ...clearing({ ...scene, stand: rows })];
  }

  render() {
    const { host } = this;
    const { dark, zoom } = host.look();
    const pixel = this.pixel();
    const paint = brush(pixel, { dark, zoom });
    const { px, box, sprite } = paint;
    const all = this.groves();
    const waiting = this.waiting(all);
    const company = this.company(all);
    // The lower edge and the middle stay where they are, on even px, which are whole pixels of the screen.
    const left = (Math.round((this.size.width - WIDE * pixel) / 4) * 2) / zoom;
    const top = (Math.round((this.size.height - HIGH * pixel) / 2) * 2) / zoom;
    const ground = company.places === null ? "clearing" : "places";
    const picture = `mods/tsukimori-clearing/pictures/${ground}-${dark ? "dark" : "light"}.png`;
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
      .when(this.handle !== undefined, (el) =>
        el
          .track_focus(/** @type {import("gpui-kit").FocusHandle} */ (this.handle))
          .on_key_down((event, cx) => {
            this.pressed(event);
            cx.notify();
          })
          .on_key_up((event, cx) => {
            this.released(event);
            cx.notify();
          }),
      )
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
          .children(this.things(paint, company, waiting)),
      )
      .children(this.sheet(waiting))
      .child(this.bar(all, company.hidden, waiting));
  }
}
