// Herdr sessions: saves every space, tab and split, and the agent's session in each pane,
// every 2 minutes, and rebuilds them after a reboot: it offers that by itself once per boot, and
// Restore sessions in the command palette does it any time.
// After each save, the tabs whose sessions have moved on to other work are renamed; that is on
// unless turned off from the palette.
// The work is done by flows/ (the commands) over core/ (pure functions), through the one Host that
// host.js builds; this file only schedules it and shows the result. Settings (the model, a namer
// command, the state folder) are read from herdr-sessions.json in the app's folder.
//
// It also tells the other mods, under the shared keys below, which model and effort the session in each
// terminal runs on, which the forest spirits show, which subagents run in it, and what agents asked the user.
//
// Two copies: one in the layout (a status bar block) that saves and handles the palette
// commands, and the dialog it opens, with props { dialog: true, text, title, restorable }.

import { h_flex, v_flex } from "gpui-base";
import { div, View } from "gpui-kit";
import {
  agents,
  appHome,
  checking,
  closeOverlay,
  nextCommand,
  notify,
  openOverlay,
  props,
  run,
  setShared,
  shared,
  terminals,
  theme,
} from "herdr";
import { restingAgents } from "./core/closing.js";
import { withOthers } from "./core/models.js";
import { createCommands, readSettings } from "./flows/commands.js";
import { createHost } from "./host.js";
import { DESK_KEY } from "./shared/desk-count.js";
import { SIZE } from "./shared/type-scale.js";

const SAVE_EVERY_MS = 120_000;
const NAMING_OFF = "naming-off";
const AGENTS_EVERY_MS = 5_000;
const MODELS_KEY = "tsukimori.agent-models"; // read by shared/creature.js and tsukimori-sidebar
const OTHER_MODELS_KEY = "tsukimori.other-models"; // written by session-panel
const SUBAGENTS_KEY = "tsukimori.subagents"; // read by tsukimori-sidebar
const QUESTIONS_KEY = "tsukimori.questions"; // read by tsukimori-sidebar, session-panel and tsukimori-clearing
const UNSAVED_KEY = "tsukimori.unsaved"; // read by tsukimori-clearing
const DRIVERS_KEY = "tsukimori.drivers"; // read by tsukimori-clearing
const DISMISSED_KEY = "tsukimori.dismissed-questions"; // written by tsukimori-sidebar

/** @typedef {import("herdr").HexColour} HexColour */
/** @typedef {import("gpui-kit").Context} Cx */
/**
 * What the layout or openOverlay gave this copy.
 * @typedef {{ dialog?: boolean, text?: string, title?: string, restorable?: boolean, overlay: string }} Props
 */
/** @typedef {ReturnType<typeof createCommands>} Commands */

// props() is typed `any` by Herdr; it is an object, or nothing, and these are its keys.
const viewProps = () => /** @type {Props} */ (props() ?? {});

/**
 * @param {unknown} error
 * @returns {string} one line saying what went wrong
 */
function oneLine(error) {
  const text = error instanceof Error ? error.message : String(error);
  return (
    text
      .trim()
      .split("\n")
      .filter((line) => line.trim() !== "")
      .pop() ?? "failed"
  );
}

export default class HerdrSessions extends View {
  /**
   * @param {unknown} _props
   * @param {import("gpui-kit").AsyncContext} cx
   */
  init(_props, cx) {
    // props(), not init's argument: an overlay's props reach the view through props() only. A
    // dialog copy that took itself for the status bar copy would start a second save timer and a
    // second command loop, and Restore would then run twice.
    this.handle = cx.focus_handle();
    if (viewProps().dialog) {
      this.handle.focus();
      return;
    }
    this.label = "sessions: not saved yet";
    this.failed = false;
    /** @type {"" | "save" | "restore"} what runs now; the two never run at once */
    this.busy = "";
    this.asked = { restore: false, save: false }; // from the palette while something ran
    this.naming = false;
    this.reading = false;
    if (checking()) return;
    // The host and the settings are made once, here; a command waits for them, so a bad settings file
    // is reported by whichever command runs first instead of stopping the mod.
    /** @type {Promise<Commands>} */
    this.commands = readSettingsAndBind(cx);
    this.commands.catch((error) => {
      this.failed = true;
      this.label = `sessions: ${oneLine(error)}`;
      cx.notify();
    });
    cx.timer.every(SAVE_EVERY_MS, (cx) => this.save(cx, false));
    this.save(cx, false);
    cx.timer.every(AGENTS_EVERY_MS, (cx) => this.publishAgents(cx));
    this.publishAgents(cx);
    this.offerOnce(cx);
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command === "save") this.save(cx, true);
        else if (command === "restore") this.preview(cx);
        else if (command === "restore-now") this.restore(cx);
        else if (command === "name-now") this.name(cx, true);
        else if (command === "toggle-naming") this.toggleNaming(cx);
        else if (command === "list") this.list(cx);
      }
    });
  }

  /**
   * @param {Cx} cx
   * @param {boolean} announce
   */
  save(cx, announce) {
    if (this.busy) {
      this.asked.save ||= announce;
      return;
    }
    this.busy = "save";
    cx.spawn(async (cx) => {
      /** @type {{ ok: boolean, message: string }} */
      let result;
      try {
        const saved = await (await this.commands).save();
        result = { ok: true, message: saved.message };
      } catch (error) {
        result = { ok: false, message: oneLine(error) };
      }
      this.busy = "";
      const time = new Date().toTimeString().slice(0, 5);
      this.failed = !result.ok;
      this.label = result.ok ? `sessions saved ${time}` : `sessions: ${result.message}`;
      if (announce)
        notify({
          title: result.ok ? "Sessions saved" : "Save failed",
          body: result.message,
          level: result.ok ? "success" : "error",
        });
      cx.notify();
      this.name(cx, false);
      this.runAsked(cx);
    });
  }

  /**
   * Tells the other mods what each agent runs on, its subagents, what waits for the user and what is not saved. Setting a shared
   * value draws every mod again, so only a change is told.
   * @param {Cx} cx
   */
  publishAgents(cx) {
    if (this.reading) return;
    this.reading = true;
    cx.spawn(async () => {
      try {
        const here = agents();
        const dismissed = shared(DISMISSED_KEY);
        const addresses = here.map((agent) => agent.address);
        const told = await (await this.commands).agents(
          addresses,
          restingAgents(here, terminals()),
          Array.isArray(dismissed) ? dismissed : [],
        );
        for (const [key, value] of /** @type {const} */ ([
          [MODELS_KEY, withOthers(told.models, shared(OTHER_MODELS_KEY), addresses)],
          [SUBAGENTS_KEY, told.subagents],
          [QUESTIONS_KEY, told.questions],
          [UNSAVED_KEY, told.unsaved],
          [DRIVERS_KEY, told.drivers],
        ]))
          if (JSON.stringify(value) !== JSON.stringify(shared(key))) setShared(key, value);
      } catch (error) {
        console.warn(`herdr-sessions: agents: ${oneLine(error)}`);
      }
      try {
        const desk = await (await this.commands).desk();
        if (JSON.stringify(desk) !== JSON.stringify(shared(DESK_KEY) ?? null)) setShared(DESK_KEY, desk);
      } catch (error) {
        console.warn(`herdr-sessions: decision pages: ${oneLine(error)}`);
      }
      this.reading = false;
    });
  }

  /**
   * What was asked for while a save or a restore ran, now that it is over. A person who pressed Restore just
   * as the timer's save began must not have to find out that nothing happened.
   * @param {Cx} cx
   */
  runAsked(cx) {
    const { restore, save } = this.asked;
    this.asked = { restore: false, save: false };
    if (restore) this.restore(cx);
    if (save) this.save(cx, true); // waits its turn again when a restore has just begun
  }

  // `asked` is from the palette: it names every session now, even while the timer's naming is off.
  /**
   * @param {Cx} cx
   * @param {boolean} asked
   */
  name(cx, asked) {
    if (this.naming || (!asked && localStorage.getItem(NAMING_OFF))) return;
    this.naming = true;
    cx.spawn(async () => {
      /** @type {string[]} */
      let lines = [];
      /** @type {unknown} */
      let failure;
      try {
        lines = await (await this.commands).name(asked);
      } catch (error) {
        failure = error;
      }
      this.naming = false;
      if (failure !== undefined) console.warn(`herdr-sessions: naming: ${oneLine(failure)}`);
      if (!asked) return;
      notify({
        title: failure === undefined ? "Sessions named" : "Naming failed",
        body: failure === undefined ? `${lines.filter((l) => l.includes(" -> ")).length} renamed` : oneLine(failure),
        level: failure === undefined ? "success" : "error",
      });
    });
  }

  /** @param {Cx} cx */
  toggleNaming(cx) {
    const off = !localStorage.getItem(NAMING_OFF);
    if (off) localStorage.setItem(NAMING_OFF, "1");
    else localStorage.removeItem(NAMING_OFF);
    notify({
      title: off ? "Auto-naming off" : "Auto-naming on",
      body: off ? "Tabs keep the names they have" : "Tabs follow their sessions' latest work",
      level: "info",
    });
    if (!off) this.name(cx, false);
  }

  // After a boot, open the Restore dialog by itself when there is something to restore. Pending
  // answers more than 0 only once per boot, so a mod reload or a reopened window doesn't ask
  // again; Restore sessions in the palette still works any time.
  /** @param {Cx} cx */
  offerOnce(cx) {
    cx.spawn(async (cx) => {
      try {
        if ((await (await this.commands).pending()) > 0) this.preview(cx);
      } catch (error) {
        console.warn(`herdr-sessions: offering a restore: ${oneLine(error)}`);
      }
    });
  }

  /** @param {Cx} cx */
  preview(cx) {
    cx.spawn(async () => {
      try {
        const lines = await (await this.commands).preview();
        openOverlay({
          mod: "herdr-sessions",
          kind: "dialog",
          width: 620,
          height: 460,
          props: { dialog: true, title: "Restore sessions?", restorable: true, text: lines.join("\n") },
        });
      } catch (error) {
        notify({ title: "Nothing to restore", body: oneLine(error), level: "warning" });
      }
    });
  }

  /** @param {Cx} cx */
  list(cx) {
    cx.spawn(async () => {
      try {
        const lines = await (await this.commands).list();
        openOverlay({
          mod: "herdr-sessions",
          kind: "dialog",
          width: 620,
          height: 460,
          props: { dialog: true, title: "Saved sessions", restorable: false, text: lines.join("\n") },
        });
      } catch (error) {
        notify({ title: "Cannot list sessions", body: oneLine(error), level: "error" });
      }
    });
  }

  /** @param {Cx} cx */
  restore(cx) {
    if (this.busy) {
      if (this.busy === "save") this.asked.restore = true; // a second Restore during one is the same Restore
      return;
    }
    this.busy = "restore";
    notify({ title: "Restoring sessions", body: "Starting each terminal a moment apart", level: "info" });
    cx.spawn(async (cx) => {
      /** @type {string[]} */
      let lines = [];
      /** @type {unknown} */
      let failure;
      try {
        lines = await (await this.commands).restore();
      } catch (error) {
        failure = error;
      }
      this.busy = "";
      const failures = lines.filter((l) => l.includes("failed:"));
      const problem = failure !== undefined || failures.length > 0;
      notify({
        title: problem ? "Restore had problems" : "Sessions restored",
        body: failure !== undefined ? oneLine(failure) : (failures[0]?.trim() ?? (lines.at(-1) ?? "").trim()),
        level: problem ? "error" : "success",
      });
      cx.notify();
      this.runAsked(cx);
    });
  }

  confirm() {
    closeOverlay(viewProps().overlay);
    if (viewProps().restorable) run("herdr-sessions.restore-now");
  }

  /** @param {Cx} _cx */
  render(_cx) {
    const t = theme();
    const p = viewProps();
    if (p.dialog) return this.dialog(t, p);
    return h_flex()
      .id("herdr-sessions")
      .size_full()
      .px(12)
      .items_center()
      .justify_end()
      .bg(t.chrome)
      .border_t(1)
      .border_color(t.border)
      .text_size(SIZE.body)
      .text_color(this.failed ? t.blocked : t.dim)
      .cursor_pointer()
      .on_click(() => run("herdr-sessions.restore"))
      .child(div().truncate().child(this.label));
  }

  /**
   * @param {Record<string, HexColour>} t
   * @param {Props} p
   */
  dialog(t, p) {
    /**
     * @param {string} id
     * @param {string} label
     * @param {HexColour} bg
     * @param {HexColour} fg
     * @param {() => void} onClick
     */
    const button = (id, label, bg, fg, onClick) =>
      h_flex()
        .id(id)
        .h(32)
        .px(14)
        .items_center()
        .rounded(8)
        .border_1()
        .border_color(id === "no" ? t.input : bg)
        .bg(bg)
        .text_color(fg)
        .cursor_pointer()
        .hover((s) => s.opacity(0.88))
        .on_click(onClick)
        .child(label);
    const buttons = h_flex()
      .justify_end()
      .gap(8)
      .text_size(SIZE.body)
      .child(button("no", p.restorable ? "Cancel" : "Close", t.raised, t.foreground, () => closeOverlay(p.overlay)));
    if (p.restorable) buttons.child(button("yes", "Restore", t.solid, t.solid_foreground, () => this.confirm()));
    return v_flex()
      .id("herdr-sessions-dialog")
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "enter") this.confirm();
        else if (e.key === "escape") closeOverlay(viewProps().overlay);
        else return;
        cx.stop_propagation();
      })
      .size_full()
      .min_h(0)
      .p(18)
      .gap(12)
      .rounded(8)
      .bg(t.popover)
      .text_size(SIZE.body)
      .child(
        div()
          .text_size(SIZE.title)
          .font_semibold()
          .text_color(t.foreground)
          .child(p.title ?? "Sessions"),
      )
      .child(
        v_flex()
          .id("plan")
          .flex_1()
          .min_h(0)
          .overflow_y_scrollbar()
          .text_size(SIZE.body)
          .text_color(t.muted)
          .children(
            (p.text ?? "")
              .trimEnd()
              .split("\n")
              .map((line, i) =>
                div()
                  .id(`l${i}`)
                  .pl(line.search(/\S|$/) * 7)
                  .child(line.trim() || " "),
              ),
          ),
      )
      .child(buttons);
  }
}

/**
 * @param {Cx} cx
 * @returns {Promise<Commands>}
 */
async function readSettingsAndBind(cx) {
  const host = createHost((ms) => cx.sleep(ms));
  return createCommands(host, await readSettings(host, appHome().replaceAll("\\", "/")));
}
