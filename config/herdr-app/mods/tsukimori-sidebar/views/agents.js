// The agents list: every agent as a row with its spirit, its tab's name, how many agents it started, how long
// ago it changed and its program's logo, the live sub-agents beneath it, and the rows cut into headings by the chosen sort (priority, space, main
// space or project). The same rows draw an agent under its space in the Spaces tab, and a tab that has
// no agent as a row of its own. What is listed, in what order and under what name is core/agents.js. A session
// with open questions carries their count, and unfolded, a row for each hangs from it before its subagents;
// those whose session is not on screen are gathered above the list.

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
import { CARD_WIDTH, cardHeight, shownStatus } from "../core/questions.js";
import { subAgents } from "../core/terminals.js";
import { AGENT_MODELS_KEY, MOD_ICONS_KEY, PANE_HEADS_KEY, SUBAGENTS_KEY } from "../flows/keys.js";
import { MOD_NAME } from "../flows/settings-file.js";
import { showSession } from "../flows/show.js";
import { insideCount, questionPill, questionRow } from "./questions.js";
import { badge, icon, iconButton, nested, programPicture, ROW_HEIGHT, statusMark, TEXT } from "./ui.js";

/** @import { Context, Element } from "gpui-kit" */
/** @import { AgentFacts, Group, TabFacts } from "../core/agents.js" */
/** @import { SubAgent } from "../core/terminals.js" */
/** @import { TerminalFacts } from "../core/terminals.js" */
/** @import { Question } from "../core/questions.js" */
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
    /** @type {Set<string>} the sessions whose questions are shown */
    this.unfolded = new Set();
    /** Whether the questions of ended sessions are shown. */
    this.endedShown = false;
  }

  /**
   * Shows the agent: its space, its tab, its pane.
   * @param {AgentFacts} agent
   */
  show(agent) {
    showSession(this.host, { space: agent.space, tab: agent.tab, pane: agent.pane });
  }

  /**
   * Opens the card of a question, a popup at the pointer.
   * @param {Question} question
   * @param {SidebarModel} model
   */
  openCard(question, model) {
    const { address } = question;
    const agent = model.agents.all.find((one) => one.address === address);
    const target =
      agent === undefined
        ? address === null
          ? null
          : { terminal: address }
        : { space: agent.space, tab: agent.tab, pane: agent.pane };
    this.host.openOverlay({
      mod: MOD_NAME,
      kind: "popup",
      width: CARD_WIDTH,
      height: cardHeight(question),
      props: { view: "question", question, target },
    });
  }

  /**
   * @param {string} address
   * @param {readonly Question[]} asked
   * @param {Theme} t
   * @returns {Element | null} the count on the session's row, when it asked something
   */
  pill(address, asked, t) {
    if (asked.length === 0) return null;
    return questionPill({
      address,
      count: asked.length,
      unfolded: this.unfolded.has(address),
      theme: t,
      onClick: (cx) => {
        if (!this.unfolded.delete(address)) this.unfolded.add(address);
        cx.notify();
      },
    });
  }

  /**
   * @param {readonly Question[]} asked
   * @param {SidebarModel} model
   * @param {Theme} t
   * @returns {Element[]} a row for each question
   */
  questionRows(asked, model, t) {
    return asked.map((question) =>
      questionRow({ question, now: this.host.now(), theme: t, onClick: () => this.openCard(question, model) }),
    );
  }

  /**
   * @param {SidebarModel} model
   * @param {Theme} t
   * @returns {Element[]} the questions whose session is not on screen: a folded heading, and unfolded, its rows
   */
  endedRows(model, t) {
    const { ended } = model.questions;
    if (ended.length === 0) return [];
    const heading = h_flex()
      .id("ended-questions")
      .h(ROW_HEIGHT)
      .px(6)
      .gap(6)
      .items_center()
      .rounded(6)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_event, cx) => {
        this.endedShown = !this.endedShown;
        cx.notify();
      })
      .child(icon(this.endedShown ? "chevron-down" : "chevron-right", 12).text_color(t.dim))
      .child(
        div()
          .text_size(TEXT.caption)
          .font_medium()
          .text_color(t.blocked ?? t.foreground)
          .child("ASKED BY ENDED SESSIONS"),
      )
      .child(badge(ended.length, t))
      .child(div().flex_1().h(1).bg(t.border));
    return [heading, ...(this.endedShown ? this.questionRows(ended, model, t) : [])];
  }

  /**
   * @param {SidebarModel} model
   * @param {readonly AgentFacts[]} agents the rows of a fold
   * @param {ReadonlyMap<string, readonly TerminalFacts[]>} beneath the sub-agents drawn under them
   * @returns {number} how many questions the fold hides
   */
  questionsIn(model, agents, beneath) {
    const inside = new Set(
      agents.flatMap((agent) => [agent.address, ...subAgents(beneath, agent.address).map((sub) => sub.t.address)]),
    );
    return [...inside].reduce((sum, address) => sum + (model.questions.bySession.get(address)?.length ?? 0), 0);
  }

  /**
   * The end of a row, two columns that line up down the list: the time since the agent changed, or the pin of a
   * pinned one; then its program's logo, or under the pointer the button that pins it. The count of open
   * questions takes the place of the time, and stands before a pin.
   * @param {AgentFacts} agent
   * @param {string} age
   * @param {Theme} t
   * @param {Element | null} asks the pill of its questions
   * @returns {Element[]}
   */
  rowEnd(agent, age, t, asks) {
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
      ...(asks === null ? [] : [asks]),
      ...(agent.pinned
        ? [pin()]
        : asks === null
          ? [div().flex_none().text_size(TEXT.caption).text_color(t.dim).child(age)]
          : []),
      !agent.pinned && this.hovered === agent.address ? pin() : logo(),
    ];
  }

  /**
   * @param {AgentFacts} agent
   * @param {SidebarModel} model
   * @param {Theme} t
   * @param {ReadonlyMap<string, readonly TerminalFacts[]>} [beneath] the sub-agents that get a row beneath their
   *   parent: all of them, or in the Spaces tab those that have no tab of their own
   * @returns {Element[]} the agent's row, then its questions when unfolded, its subagents, and a row for each
   *   live sub-agent beneath it
   */
  agentRows(agent, model, t, beneath = model.agents.children) {
    const view = model.agents;
    const nameBy = this.sidebar.settings().agentName;
    const since = this.sidebar.agentSince(agent.address);
    const age = since === undefined ? "" : formatAge(this.host.now() - since);
    const subs = subAgents(view.children, agent.address);
    const top = topSubStatus(subs, view.listed);
    const runsOn = modelName(this.host.shared(AGENT_MODELS_KEY), agent.address);
    const asked = model.questions.bySession.get(agent.address) ?? [];
    const kids = subAgents(beneath, agent.address);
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
      .child(this.puff.mark(agent.address, shownStatus(agent.status, asked), t))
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
      .children(this.rowEnd(agent, age, t, this.pill(agent.address, asked, t)));
    const helpers = this.subagents(agent, t, kids.length > 0);
    const questions = this.unfolded.has(agent.address) ? this.questionRows(asked, model, t) : [];
    const followed = helpers.length > 0 || kids.length > 0;
    return [
      row,
      ...questions.map((line, n) => nested([n < questions.length - 1 || followed ? "├" : "└"], line, t)),
      ...helpers,
      ...kids.flatMap((sub, n) => this.kidRows(sub, (kids[n + 1]?.lines.length ?? 0) > sub.lines.length, model, t)),
    ];
  }

  /**
   * A sub-agent beneath the agent that started it. One that has no row of its own carries its questions here.
   * @param {SubAgent} sub
   * @param {boolean} parent whether rows of its own sub-agents follow
   * @param {SidebarModel} model
   * @param {Theme} t
   * @returns {Element[]}
   */
  kidRows({ t: kid, lines }, parent, model, t) {
    const view = model.agents;
    const own = view.model.some((agent) => agent.address === kid.address);
    const asked = own ? [] : (model.questions.bySession.get(kid.address) ?? []);
    const pill = this.pill(kid.address, asked, t);
    const row = h_flex()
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
      .child(this.puff.mark(kid.address, shownStatus(kidStatus(kid, view.listed), asked), t))
      .child(
        div()
          .flex_1()
          .min_w(0)
          .truncate()
          .child(kid.name ?? kid.template ?? kid.program?.name ?? kid.address),
      )
      .when(pill !== null, (el) => (pill === null ? el : el.child(pill)));
    const questions = this.unfolded.has(kid.address) ? this.questionRows(asked, model, t) : [];
    // Under the sub-agent, its own column of the tree goes on only while a sibling of it does.
    const under = [
      ...lines.slice(0, -1),
      lines.at(-1) === "├" ? /** @type {const} */ ("│") : /** @type {const} */ (""),
    ];
    return [
      nested(lines, row, t),
      ...questions.map((line, n) => nested([...under, n < questions.length - 1 || parent ? "├" : "└"], line, t)),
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
   * @param {SidebarModel} model
   * @param {ReadonlyMap<string, readonly TerminalFacts[]>} [beneath] the sub-agents its rows draw beneath them
   * @returns {Element}
   */
  heading(group, t, model, beneath = model.agents.children) {
    const folded = this.folded.has(group.id);
    const inside = folded ? this.questionsIn(model, group.members, beneath) : 0;
    const top = folded
      ? topMember(
          group.members.map((agent) => ({
            address: agent.address,
            status: shownStatus(agent.status, model.questions.bySession.get(agent.address) ?? []),
          })),
        )
      : null;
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
      .when(inside > 0, (el) => el.child(insideCount(group.id, inside, t)))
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
      this.heading(pinned, t, model, model.agents.tabless),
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
    const items = this.endedRows(model, t);
    for (const group of view.groups) {
      items.push(this.heading(group, t, model));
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
