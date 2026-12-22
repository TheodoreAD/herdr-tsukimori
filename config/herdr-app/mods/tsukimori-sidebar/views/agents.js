// The agents list: every agent as a row with its spirit, its tab's name, how many agents it started, how long
// ago it changed and its program's logo, the live sub-agents beneath it, and the rows cut into headings by the chosen sort (priority, space, main
// space or project). The same rows draw an agent under its space in the Spaces tab, and a tab that has
// no agent as a row of its own. What is listed, in what order and under what name is core/agents.js.

import { h_flex, v_flex } from "gpui-base";
import { div } from "gpui-kit";
import {
  formatAge,
  kidStatus,
  leadPane,
  modelName,
  rowName,
  subagentRows,
  topMember,
  topSubStatus,
} from "../core/agents.js";
import { tabIconOf } from "../core/lists.js";
import { subAgents } from "../core/terminals.js";
import { AGENT_MODELS_KEY, MOD_ICONS_KEY, PANE_HEADS_KEY, SUBAGENTS_KEY } from "../flows/keys.js";
import { badge, icon, iconButton, nested, programPicture, ROW_HEIGHT, statusMark, TEXT } from "./ui.js";

/** @import { Context, Element } from "gpui-kit" */
/** @import { AgentFacts, Group, TabFacts } from "../core/agents.js" */
/** @import { TerminalFacts } from "../core/terminals.js" */
/** @import { Host, HostSpace, Theme } from "../flows/host-type.js" */
/** @import { SidebarModel } from "../flows/sidebar.js" */
/** @import { createSidebar } from "../flows/sidebar.js" */
/** @import { Puff } from "./puff.js" */

/** What each way of gathering agents is called, in the order the sort buttons show them. */
const SORT_LABELS = /** @type {const} */ ({
  priority: "By priority",
  space: "By space",
  "main-space": "By main space",
  project: "Grouped by project",
});

export class AgentsPanel {
  /**
   * @param {Host} host
   * @param {ReturnType<typeof createSidebar>} sidebar
   * @param {Puff} puff
   */
  constructor(host, sidebar, puff) {
    this.host = host;
    this.puff = puff;
    this.sidebar = sidebar;
    /** @type {Set<string>} the headings someone folded */
    this.folded = new Set();
    /** @type {string | null} the agent whose row the pointer is on, which offers its pin */
    this.hovered = null;
  }

  /**
   * Shows the agent: its space, its tab, its pane.
   * @param {AgentFacts} agent
   */
  show(agent) {
    this.host.run("space.select", { id: agent.space });
    this.host.run("tab.select", { id: agent.tab });
    this.host.run("pane.focus", { pane: agent.pane });
  }

  /**
   * The end of a row, two columns that line up down the list: the time since the agent changed, or the pin of a
   * pinned one; then its program's logo, or under the pointer the button that pins it.
   * @param {AgentFacts} agent
   * @param {string} age
   * @param {Theme} t
   * @returns {Element[]}
   */
  rowEnd(agent, age, t) {
    const pin = () =>
      iconButton({
        id: `pin-${agent.address}`,
        icon: agent.pinned ? "pin-off" : "pin",
        label: agent.pinned ? "Unpin" : "Pin to the top",
        theme: t,
        muted: !agent.pinned,
        size: 12,
        onClick: () => this.host.run("terminal.pin", { terminal: agent.address, pinned: !agent.pinned }),
      });
    const { icon: file, tint } = agent.program;
    const logo = () =>
      h_flex()
        .id(`logo-${agent.address}`)
        .size(ROW_HEIGHT - 4)
        .flex_none()
        .items_center()
        .justify_center()
        .opacity(agent.focused ? 1 : 0.7)
        .child(programPicture(file === null ? null : { icon: file, tint }, 12, t.muted));
    return [
      agent.pinned ? pin() : div().flex_none().text_size(TEXT.caption).text_color(t.dim).child(age),
      !agent.pinned && this.hovered === agent.address ? pin() : logo(),
    ];
  }

  /**
   * @param {AgentFacts} agent
   * @param {SidebarModel} model
   * @param {Theme} t
   * @param {ReadonlyMap<string, readonly TerminalFacts[]>} [beneath] the sub-agents that get a row beneath their
   *   parent: all of them, or in the Spaces tab those that have no tab of their own
   * @returns {Element[]} the agent's row, then a row for each live sub-agent beneath it
   */
  agentRows(agent, model, t, beneath = model.agents.children) {
    const view = model.agents;
    const nameBy = this.sidebar.settings().agentName;
    const since = this.sidebar.agentSince(agent.address);
    const age = since === undefined ? "" : formatAge(this.host.now() - since);
    const subs = subAgents(view.children, agent.address);
    const top = topSubStatus(subs, view.listed);
    const runsOn = modelName(this.host.shared(AGENT_MODELS_KEY), agent.address);
    const row = h_flex()
      .id(`agent-${agent.address}`)
      .h(ROW_HEIGHT)
      .px(6)
      .gap(6)
      .items_center()
      .rounded(6)
      .cursor_pointer()
      .text_size(TEXT.body)
      .text_color(agent.focused ? t.foreground : t.muted)
      .when(agent.focused, (el) => el.bg(t.selected))
      .when(!agent.focused, (el) => el.hover((s) => s.bg(t.hover)))
      .on_hover((over, cx) => {
        if (!over && this.hovered !== agent.address) return;
        this.hovered = over ? agent.address : null;
        cx.notify();
      })
      .on_click((_event, cx) => {
        this.show(agent);
        cx.notify();
      })
      .child(this.puff.mark(agent.address, agent.status, t))
      .child(
        div()
          .flex_1()
          .min_w(0)
          .truncate()
          .tooltip([agent.program.name ?? "Agent", runsOn, agent.space_name].filter(Boolean).join(" · "))
          .child(rowName(agent, view.label(agent), nameBy)),
      )
      .when(top !== null, (el) =>
        el.child(
          div()
            .id(`started-${agent.address}`)
            .flex_none()
            .text_size(TEXT.caption)
            .text_color((top === "idle" ? undefined : t[top ?? "dim"]) ?? t.dim)
            .tooltip(`${subs.length} started by this session`)
            .child(`+${subs.length}`),
        ),
      )
      .children(this.rowEnd(agent, age, t));
    return [
      row,
      ...this.subagents(agent, t, subAgents(beneath, agent.address).length > 0),
      ...subAgents(beneath, agent.address).map(({ t: kid, lines }) =>
        nested(
          lines,
          h_flex()
            .id(`sub-${kid.address}`)
            .h(ROW_HEIGHT)
            .px(6)
            .gap(6)
            .items_center()
            .rounded(6)
            .cursor_pointer()
            .text_size(TEXT.label)
            .text_color(t.dim)
            .hover((s) => s.bg(t.hover))
            .on_click(() => this.host.run("pane.focus", { terminal: kid.address }))
            .child(this.puff.mark(kid.address, kidStatus(kid, view.listed), t))
            .child(
              div()
                .flex_1()
                .min_w(0)
                .truncate()
                .child(kid.name ?? kid.template ?? kid.program?.name ?? kid.address),
            ),
          t,
        ),
      ),
    ];
  }

  /**
   * The subagents a session runs now, drawn as sessions are but hung from theirs by a tree line: the spirit
   * of what each runs on, its task, how long it has run, and the logo. They have no pin, and a click shows the
   * session they work for, because none of them is a session.
   * @param {AgentFacts} agent
   * @param {Theme} t
   * @param {boolean} followed whether other rows hang from the same session after these
   * @returns {Element[]}
   */
  subagents(agent, t, followed) {
    const models = this.host.shared(AGENT_MODELS_KEY);
    const { rows, more } = subagentRows(this.host.shared(SUBAGENTS_KEY), agent.address, models);
    const { icon: file, tint } = agent.program;
    const line = (/** @type {string} */ id) =>
      h_flex()
        .id(id)
        .h(ROW_HEIGHT)
        .px(6)
        .gap(6)
        .items_center()
        .rounded(6)
        .cursor_pointer()
        .text_size(TEXT.body)
        .text_color(t.muted)
        .hover((s) => s.bg(t.hover))
        .on_click((_event, cx) => {
          this.show(agent);
          cx.notify();
        });
    const lines = [
      ...rows.map(({ id, name, model, at, runs }) =>
        line(`subagent-${id}`)
          .tooltip([name, model, "a subagent of the session above"].filter(Boolean).join(" · "))
          .child(this.puff.mark(id, "working", t, runs))
          .child(div().flex_1().min_w(0).truncate().child(name))
          .child(
            div()
              .flex_none()
              .text_size(TEXT.caption)
              .text_color(t.dim)
              .child(at === null ? "" : formatAge(this.host.now() - at)),
          )
          .child(
            h_flex()
              .size(ROW_HEIGHT - 4)
              .flex_none()
              .items_center()
              .justify_center()
              .opacity(0.7)
              .child(programPicture(file === null ? null : { icon: file, tint }, 12, t.muted)),
          ),
      ),
      ...(more > 0 ? [line(`subagents-more-${agent.address}`).text_color(t.dim).child(`+${more} more`)] : []),
    ];
    return lines.map((row, n) => nested([n < lines.length - 1 || followed ? "├" : "└"], row, t));
  }

  /**
   * A tab with no agent in it, as a row: the picture of its program (or of what a mod pane in it
   * published), and its name.
   * @param {HostSpace} space
   * @param {TabFacts} tab
   * @param {SidebarModel} model
   * @param {Theme} t
   * @returns {Element}
   */
  tabRow(space, tab, model, t) {
    const panes = model.agents.panesByTab.get(tab.id) ?? [];
    const picture = tabIconOf(
      leadPane(tab.id, panes)?.program,
      panes,
      this.host.shared(PANE_HEADS_KEY),
      this.host.shared(MOD_ICONS_KEY),
    );
    const lit = model.shownTab === tab.id;
    return h_flex()
      .id(`tab-${tab.id}`)
      .h(ROW_HEIGHT)
      .px(6)
      .gap(6)
      .items_center()
      .rounded(6)
      .cursor_pointer()
      .text_size(TEXT.body)
      .text_color(lit ? t.foreground : t.muted)
      .when(lit, (el) => el.bg(t.selected))
      .when(!lit, (el) => el.hover((s) => s.bg(t.hover)))
      .on_click((_event, cx) => {
        this.host.run("space.select", { id: space.id });
        this.host.run("tab.select", { id: tab.id });
        cx.notify();
      })
      .child(programPicture(picture, 14, lit ? t.foreground : t.muted))
      .child(div().flex_1().min_w(0).truncate().child(tab.name));
  }

  /**
   * @param {Group} group
   * @param {Theme} t
   * @returns {Element}
   */
  heading(group, t) {
    const folded = this.folded.has(group.id);
    const top = folded ? topMember(group.members) : null;
    return h_flex()
      .id(`heading-${group.id}`)
      .h(ROW_HEIGHT)
      .px(6)
      .gap(6)
      .items_center()
      .rounded(6)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_event, cx) => {
        if (!this.folded.delete(group.id)) this.folded.add(group.id);
        cx.notify();
      })
      .child(icon(folded ? "chevron-right" : "chevron-down", 12).text_color(t.dim))
      .child(
        div()
          .text_size(TEXT.caption)
          .font_medium()
          .text_color((group.status === null ? undefined : t[group.status]) ?? t.dim)
          .child(group.label.toUpperCase()),
      )
      .child(badge(group.members.length, t))
      .child(div().flex_1().h(1).bg(t.border))
      .when(top !== null, (el) => el.child(statusMark(top.address, top.status)));
  }

  /**
   * The pinned agents, for the top of the Spaces tab, where an agent that has a tab is not beneath its parent.
   * @param {SidebarModel} model
   * @param {Theme} t
   * @returns {Element[]}
   */
  pinnedRows(model, t) {
    const pinned = model.plan.pinned;
    if (pinned === undefined) return [];
    return [
      this.heading(pinned, t),
      ...(this.folded.has(pinned.id)
        ? []
        : pinned.members.flatMap((agent) => this.agentRows(agent, model, t, model.agents.tabless))),
    ];
  }

  /**
   * @param {SidebarModel} model
   * @param {Theme} t
   * @returns {Element} the list, cut into the sort's headings
   */
  render(model, t) {
    const view = model.agents;
    /** @type {Element[]} */
    const items = [];
    for (const group of view.groups) {
      items.push(this.heading(group, t));
      if (!this.folded.has(group.id)) for (const agent of group.members) items.push(...this.agentRows(agent, model, t));
    }
    if (view.groups.length === 0) {
      items.push(div().px(10).py(8).text_size(TEXT.label).text_color(t.dim).child("No agents are running."));
    }
    return v_flex().id("agents-list").flex_1().min_h(0).px(4).gap(1).overflow_y_scroll().children(items);
  }

  /**
   * @param {Theme} t
   * @param {string} current
   * @returns {Element[]} the sort buttons, one per way of gathering agents
   */
  sortButtons(t, current) {
    return Object.entries(SORT_LABELS).map(([id, label]) =>
      h_flex()
        .id(`agents-sort-${id}`)
        .h(22)
        .px(7)
        .items_center()
        .rounded(5)
        .cursor_pointer()
        .text_size(TEXT.caption)
        .text_color(current === id ? t.foreground : t.dim)
        .when(current === id, (el) => el.bg(t.selected))
        .when(current !== id, (el) => el.hover((s) => s.bg(t.hover)))
        .tooltip(label)
        .on_click((_event, /** @type {Context} */ cx) => {
          this.sidebar.setAgentsSort(id);
          cx.notify();
        })
        .child(label.replace("By ", "").replace("Grouped by ", "")),
    );
  }
}
