// The line over a pane, drawn like the sidebar's row for the same session: its spirit, asleep when it is
// idle, its space on the space's colour, its name, how long it has been so, and its program's logo. A shell
// keeps its program's picture and shows its folder. Under the pointer come the buttons that split, zoom and
// close the pane. One copy runs for each pane, so it reads what other parts have found and starts nothing.

import { h_flex } from "gpui-base";
import { div } from "gpui-kit";
import { formatAge, modelName } from "../core/agents.js";
import { fillOf, readColours, washOf } from "../core/colours.js";
import { tabIconOf } from "../core/lists.js";
import { paneLine } from "../core/pane-line.js";
import { placeQuestions } from "../core/questions.js";
import { DEFAULT_SETTINGS } from "../core/settings.js";
import { readChanges } from "../core/sorting.js";
import {
  AGENT_CHANGES_KEY,
  AGENT_MODELS_KEY,
  COLOURS_KEY,
  MOD_ICONS_KEY,
  PANE_HEADS_KEY,
  QUESTIONS_KEY,
} from "../flows/keys.js";
import { readSettings } from "../flows/settings-file.js";
import { shownStatus } from "../shared/waiting.js";
import { Puff } from "./puff.js";
import { iconButton, nameChip, programPicture, ROW_HEIGHT, TEXT } from "./ui.js";

/** @import { AsyncContext, Context, Element } from "gpui-kit" */
/** @import { AgentFacts } from "../core/agents.js" */
/** @import { Host, HostPane, Theme } from "../flows/host-type.js" */

/** How often the age is written anew while nothing else happens, in ms. */
const AGE_MS = 30_000;

export class PaneLineView {
  /** @param {Host} host */
  constructor(host) {
    this.host = host;
    this.puff = new Puff(host);
    this.settings = DEFAULT_SETTINGS;
    this.hovered = false;
  }

  /** @param {AsyncContext} cx */
  init(cx) {
    if (this.host.checking()) return;
    cx.spawn(async (inner) => {
      this.settings = await readSettings(this.host);
      inner.notify();
    });
    cx.timer.every(AGE_MS, (inner) => inner.notify());
  }

  /**
   * @param {AgentFacts} agent
   * @returns {string} how long it has been in its state, as the sidebar's list noted it
   */
  age(agent) {
    const stamp = readChanges(this.host.shared(AGENT_CHANGES_KEY))[agent.address];
    return stamp === undefined ? "" : formatAge(this.host.now() - stamp.at);
  }

  /**
   * @param {HostPane} pane
   * @param {Theme} t
   * @returns {Element[]}
   */
  buttons(pane, t) {
    const button = (
      /** @type {string} */ icon,
      /** @type {string} */ label,
      /** @type {string} */ command,
      /** @type {Record<string, unknown>} */ args = {},
    ) =>
      iconButton({
        id: `pane-${icon}-${pane.pane}`,
        icon,
        label,
        theme: t,
        muted: true,
        onClick: () => this.host.run(command, { ...args, pane: pane.pane }),
      });
    return [
      button("split-right", "Split to the right", "pane.split", { direction: "right" }),
      button("split-down", "Split downwards", "pane.split", { direction: "down" }),
      pane.zoomed ? button("unzoom", "Back to the split", "pane.zoom") : button("zoom", "Zoom", "pane.zoom"),
      button("close", "Close", "pane.close"),
    ];
  }

  /**
   * @param {Context} cx
   * @returns {Element}
   */
  render(cx) {
    const { host } = this;
    this.puff.begin(cx);
    const t = host.theme();
    const panes = host.panes();
    const pane = panes.find((one) => one.pane === host.props().pane);
    if (pane === undefined) return div();
    const { space, agent, name, detail } = paneLine({
      pane,
      panes,
      agents: host.agents(),
      spaces: host.spaces(),
      home: host.home(),
      nameBy: this.settings.agentName,
    });
    const asked =
      agent === null
        ? []
        : (placeQuestions(host.shared(QUESTIONS_KEY), new Set([agent.address])).bySession.get(agent.address) ?? []);
    const wash = space === null ? null : washOf(fillOf(readColours(host.shared(COLOURS_KEY))[space.id], t));
    const text = pane.focused ? t.foreground : t.muted;
    const runsOn = agent === null ? null : modelName(host.shared(AGENT_MODELS_KEY), agent.address);
    return h_flex()
      .id(`pane-line-${pane.pane}`)
      .size_full()
      .px(8)
      .gap(6)
      .items_center()
      .bg(t.background)
      .border_b(1)
      .border_color(t.border)
      .text_size(TEXT.body)
      .on_hover((hovered, inner) => {
        this.hovered = hovered;
        inner.notify();
      })
      .on_click(() => host.run("pane.focus", { pane: pane.pane }))
      .child(
        agent === null
          ? programPicture(
              tabIconOf(pane.program, [pane], host.shared(PANE_HEADS_KEY), host.shared(MOD_ICONS_KEY)),
              14,
              t.dim,
            )
          : this.puff.mark(agent.address, shownStatus(agent.status, asked), t),
      )
      .when(space !== null, (el) => (space === null ? el : el.child(nameChip(space.name, wash, text).flex_none())))
      .child(div().id("pane-line-name").min_w(0).truncate().font_medium().text_color(text).child(name))
      .child(div().id("pane-line-detail").flex_1().min_w(0).truncate().text_color(t.dim).child(detail))
      .when(this.hovered, (el) => el.children(this.buttons(pane, t)))
      .when(agent !== null, (el) =>
        agent === null
          ? el
          : el
              .child(
                div().id("pane-line-age").flex_none().text_size(TEXT.caption).text_color(t.dim).child(this.age(agent)),
              )
              .child(
                h_flex()
                  .id("pane-line-logo")
                  .size(ROW_HEIGHT - 4)
                  .flex_none()
                  .items_center()
                  .justify_center()
                  .opacity(pane.focused ? 1 : 0.7)
                  .tooltip([agent.program.name ?? "Agent", runsOn].filter(Boolean).join(" · "))
                  .child(
                    programPicture(
                      agent.program.icon === null ? null : { icon: agent.program.icon, tint: agent.program.tint },
                      12,
                      t.muted,
                    ),
                  ),
              ),
      );
  }
}
