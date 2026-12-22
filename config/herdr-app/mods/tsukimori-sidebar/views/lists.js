// The lists block: Spaces (each space with its tabs and agents beneath it as a tree) and Agents (gathered
// by the chosen sort), whichever tab is chosen. The tabs are on the sidebar's top row (views/top-row.js);
// this draws them itself in a layout without that row, and when the row has no room for them. A layout may
// also place the spaces or the agents alone, by `props.view`. One class serves all three, because the
// spaces tab draws agents, and the agents and spaces share one state (flows/sidebar.js) that the views do
// not copy.

import { h_flex, v_flex } from "gpui-base";
import { hasView } from "../core/layout-tree.js";
import { treeLines } from "../core/lists.js";
import { DEFAULT_SETTINGS } from "../core/settings.js";
import { readTab } from "../core/top-row.js";
import { LISTS_TAB_KEY, TAB_KEY } from "../flows/keys.js";
import { MOD_NAME, readSettings } from "../flows/settings-file.js";
import { createSidebar } from "../flows/sidebar.js";
import { AgentsPanel } from "./agents.js";
import { Puff } from "./puff.js";
import { RowParts } from "./row-parts.js";
import { createRunner } from "./runner.js";
import { SpacesPanel } from "./spaces.js";
import { nested, TEXT } from "./ui.js";

/** @import { AsyncContext, Context, Element } from "gpui-kit" */
/** @import { Host, Theme } from "../flows/host-type.js" */
/** @import { SidebarModel, SpaceRow } from "../flows/sidebar.js" */

/** How often the sidebar looks at the world for work to start, in ms. */
const TICK_MS = 250;

export class ListsView {
  /**
   * @param {Host} host
   * @param {"lists" | "spaces" | "agents"} mode which part this copy draws
   */
  constructor(host, mode) {
    this.host = host;
    this.mode = mode;
    this.sidebar = createSidebar(host, DEFAULT_SETTINGS);
    this.parts = new RowParts(host);
    this.orderKey = "";
    this.puff = new Puff(host);
    /** @type {SpacesPanel | undefined} */
    this.spaces = undefined;
    /** @type {AgentsPanel | undefined} */
    this.agents = undefined;
  }

  /** @param {AsyncContext} cx */
  init(cx) {
    const { host } = this;
    const runner = createRunner(cx);
    this.spaces = new SpacesPanel(host, this.sidebar, runner);
    this.agents = new AgentsPanel(host, this.sidebar, this.puff);
    // A check loads the mod and runs init for real: what follows reads files and starts timers.
    if (host.checking()) return;
    this.takeOverTab();
    cx.spawn(async (inner) => {
      this.sidebar.useSettings(await readSettings(host));
      this.sidebar.tick(runner);
      inner.notify();
    });
    cx.timer.every(TICK_MS, () => this.sidebar.tick(runner));
  }

  /** The tab was kept in local storage once: it becomes the shared one, so the top row agrees. */
  takeOverTab() {
    if (this.host.shared(TAB_KEY) !== null) return;
    const saved = this.host.recall(LISTS_TAB_KEY);
    if (saved !== null) this.host.setShared(TAB_KEY, readTab(saved));
  }

  /**
   * @param {SidebarModel} model
   * @param {Theme} t
   * @returns {(row: SpaceRow) => Element[]} the rows beneath a space: its tabs, and the agents among them
   */
  underOf(model, t) {
    const agents = this.agents;
    return (row) =>
      treeLines(row.space, row, model.plan).flatMap((line) => {
        const [first, ...subs] =
          line.agent === null
            ? [line.tab === null ? undefined : agents?.tabRow(row.space, line.tab, model, t)]
            : (agents?.agentRows(line.agent, model, t, model.agents.tabless) ?? []);
        if (first === undefined) return [];
        return [nested(line.lines, first, t), ...subs.map((sub) => nested(line.subLines, sub, t))];
      });
  }

  /**
   * @param {SidebarModel} model
   * @param {readonly SpaceRow[]} rows
   * @returns {number} the questions of the sessions drawn beneath these spaces
   */
  questionsUnder(model, rows) {
    const spaces = new Set(rows.map((row) => row.space.id));
    const pinned = new Set(model.plan.pinList);
    const agents = model.agents.all.filter((agent) => spaces.has(agent.space) && !pinned.has(agent.address));
    return this.agents?.questionsIn(model, agents, model.agents.tabless) ?? 0;
  }

  /**
   * Tells next-agent the order the rows are drawn in, once per change.
   * @param {readonly string[]} order
   */
  publish(order) {
    const key = order.join("\n");
    if (key === this.orderKey || this.host.checking()) return;
    this.orderKey = key;
    this.sidebar.publishOrder(order);
  }

  /**
   * @returns {"full" | "tabs" | "toggle" | null} what stands above the list: the whole row in a layout
   *   without the `top` view (the prop `tabs` overrides), else what that view has no room for
   */
  header() {
    const { host } = this;
    const { tabs } = host.props();
    const own = typeof tabs === "boolean" ? tabs : !hasView(host.layout(), MOD_NAME, "top");
    return own ? "full" : this.parts.plan().under;
  }

  /**
   * @param {"full" | "tabs" | "toggle"} what
   * @param {Theme} t
   * @param {SidebarModel} model
   * @returns {Element}
   */
  headerRow(what, t, model) {
    const row = h_flex()
      .id("lists-header")
      .px(8)
      .py(6)
      .mb(4)
      .border_b(1)
      .border_color(t.border)
      .flex_none()
      .gap(4)
      .items_center();
    if (what === "toggle") return row.justify_center().child(this.parts.foldButton(t, true));
    row.child(this.parts.tabs(t, model.agents.count));
    return what === "full" ? row.children(this.parts.buttons(t)) : row;
  }

  /**
   * @param {Context} cx
   * @returns {Element}
   */
  render(cx) {
    const { host } = this;
    this.puff.begin(cx);
    const t = host.theme();
    const model = this.sidebar.build();
    const spaces = this.spaces;
    const agents = this.agents;
    const root = v_flex().id("tsukimori-sidebar-lists").size_full().min_h(0).bg(t.chrome).text_size(TEXT.body);
    if (spaces === undefined || agents === undefined) return root;
    if (this.mode === "agents") {
      this.publish(model.agents.list.map((agent) => agent.address));
      return root.child(agents.render(model, t));
    }
    const drawSpaces = () =>
      spaces.render(model, {
        t,
        under: this.mode === "lists" ? this.underOf(model, t) : () => [],
        above: this.mode === "lists" ? [...agents.endedRows(model, t), ...agents.pinnedRows(model, t)] : [],
        // A list of spaces alone shows no session, so no fold of it hides a question.
        inside: this.mode === "lists" ? (rows) => this.questionsUnder(model, rows) : () => 0,
        cx,
      });
    if (this.mode === "spaces") {
      this.publish(model.order);
      return root.child(drawSpaces());
    }
    const header = this.header();
    if (header === null) root.pt(4);
    else root.child(this.headerRow(header, t, model));
    if (this.parts.tab() === "agents") {
      this.publish(model.agents.list.map((agent) => agent.address));
      return root.child(agents.render(model, t));
    }
    this.publish(model.order);
    return root.child(drawSpaces());
  }
}
