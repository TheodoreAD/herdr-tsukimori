// The list of plans: a line of counts, a row for each open plan, which opens to its questions and has a
// Start button, and under them the plans finished last. `panel` is the mod's view, which holds what was
// read and what is open.

import { h_flex, v_flex } from "gpui-base";
import { div } from "gpui-kit";
import { SIZE } from "../shared/type-scale.js";

/** @import { Element } from "gpui-kit" */
/** @import { FinishedPlan, Plan, Plans, Theme } from "./types.js" */

/**
 * @typedef {object} Panel what the list needs of the mod's view
 * @property {Plans | null} plans
 * @property {string} message shown while there are no plans to show
 * @property {Set<string>} open paths of the plans whose questions are shown
 * @property {(path: string, cx: import("gpui-kit").Context) => void} toggle
 * @property {(plan: Plan, cx: import("gpui-kit").Context) => void} start
 */

const GROUPS = ["in-progress", "planned", "blocked", "idea"]; // the order plans are listed in
// Not from the theme: its green is as pale as its amber, and the two dots read as one colour.
const READY = "#34d168";

/**
 * @param {string} group
 * @param {number} n
 */
const groupLabel = (group, n) => (group === "idea" ? (n === 1 ? "idea" : "ideas") : group.replace("-", " "));

/**
 * "2 in progress · 5 ideas · 1 other". A status can be any words the author wrote, a whole sentence too, so
 * what is none of the known groups is counted together: spelled out, it would push the counts off the line.
 * @param {Record<string, number>} counts
 */
function countsLine(counts) {
  const said = GROUPS.filter((group) => counts[group]).map(
    (group) => `${counts[group]} ${groupLabel(group, counts[group] ?? 0)}`,
  );
  const others = Object.entries(counts).reduce((sum, [group, n]) => (GROUPS.includes(group) ? sum : sum + n), 0);
  return [...said, ...(others > 0 ? [`${others} other`] : [])].join(" · ");
}

/**
 * @param {Panel} panel
 * @param {Theme} t
 * @returns {Element}
 */
export function plansList(panel, t) {
  const root = v_flex()
    .id("plans-panel")
    .size_full()
    .min_h(0)
    .bg(t.surface)
    .text_size(SIZE.body)
    .text_color(t.foreground);
  if (!panel.plans) return root.child(div().p(16).text_color(t.dim).child(panel.message));
  const { counts, plans, finished = [] } = panel.plans;
  const header = h_flex()
    .h(32)
    .px(14)
    .flex_none()
    .items_center()
    .border_b(1)
    .border_color(t.border)
    .text_size(SIZE.small)
    .text_color(t.dim)
    .child(
      div()
        .flex_1()
        .min_w(0)
        .truncate()
        .child(countsLine(counts) || "No open plans"),
    )
    .child(div().child(`${plans.length} shown`));
  const list = v_flex()
    .id("plans-list")
    .flex_1()
    .min_h(0)
    .overflow_y_scrollbar()
    .children(plans.map((plan) => planRow(panel, t, plan)));
  if (finished.length) {
    list.child(
      div().px(14).pt(14).pb(4).text_size(SIZE.small).font_semibold().text_color(t.dim).child("Recently finished"),
    );
    for (const plan of finished) list.child(finishedRow(t, plan));
  }
  return root.child(header).child(list);
}

/**
 * A plan that is done, often already retired from the tree: nothing to open or start.
 * @param {Theme} t
 * @param {FinishedPlan} plan
 */
function finishedRow(t, plan) {
  return v_flex()
    .id(`done-${plan.file}`)
    .gap(3)
    .pl(30)
    .pr(14)
    .py(7)
    .border_b(1)
    .border_color(t.border)
    .child(div().h(18).truncate().text_color(t.muted).child(plan.title))
    .child(
      div().text_size(SIZE.small).text_color(t.dim).child([plan.status, plan.finished].filter(Boolean).join(" · ")),
    );
}

/**
 * The colour of a plan's light.
 * @param {Theme} t
 * @param {Plan} plan
 * @param {boolean} waiting in progress, with questions only the person can answer
 */
function lightColor(t, plan, waiting) {
  if (plan.status === "in-progress") return waiting ? t.working : READY;
  if (plan.status === "planned") return t.accent;
  return plan.status.startsWith("blocked") ? t.blocked : t.dim;
}

/**
 * @param {Panel} panel
 * @param {Theme} t
 * @param {Plan} plan
 */
function planRow(panel, t, plan) {
  // An in-progress plan's light says whether it can be worked on: solid green when no question is
  // open, a hollow amber ring while it waits for answers, so shape tells them apart too.
  const waiting = plan.status === "in-progress" && plan.questions > 0;
  const color = lightColor(t, plan, waiting);
  const dot = div().w(8).h(8).rounded(4);
  const facts = [
    plan.status.startsWith("blocked") ? "blocked" : plan.status,
    plan.created ? `created ${plan.created}` : null,
    plan.updated ? `updated ${plan.updated}` : null,
    plan.questions ? `${plan.questions} open question${plan.questions === 1 ? "" : "s"}` : null,
    plan.where === "store" ? "store" : null,
  ].filter(Boolean);
  const questions = plan.open_questions;
  const open = panel.open.has(plan.path);
  // The dot, title and facts open the questions; the Start button beside them is a separate target,
  // so pressing it does not also fold or unfold the row. The fold arrow sits under the dot, away
  // from Start, where it would read as that button's play glyph.
  const marks = v_flex()
    .w(8)
    .flex_none()
    .items_center()
    .gap(3)
    .child(
      h_flex()
        .h(18)
        .items_center()
        .child(waiting ? dot.border_2().border_color(color) : dot.bg(color)),
    )
    // A fixed height: the line box of text this size would push the row apart.
    .when(questions.length > 0, (el) =>
      el.child(
        h_flex()
          .h(14)
          .items_center()
          .child(
            div()
              .text_size(SIZE.title)
              .text_color(t.muted)
              .child(open ? "▾" : "▸"),
          ),
      ),
    );
  const label = h_flex()
    .id(`plan-${plan.file}`)
    .flex_1()
    .min_w(0)
    .gap(8)
    .items_start()
    .when(questions.length > 0, (el) => el.cursor_pointer().on_click((_e, cx) => panel.toggle(plan.path, cx)))
    .child(marks)
    .child(
      v_flex()
        .flex_1()
        .min_w(0)
        .gap(3)
        .child(div().h(18).truncate().text_color(t.foreground).child(plan.title))
        .child(div().text_size(SIZE.small).text_color(t.dim).child(facts.join(" · "))),
    );
  const start = div()
    .id(`start-${plan.file}`)
    .px(8)
    .py(2)
    .rounded(5)
    .border_1()
    .border_color(t.border)
    .text_size(SIZE.small)
    .text_color(t.muted)
    .cursor_pointer()
    .hover((s) => s.bg(t.raised))
    .on_click((_e, cx) => panel.start(plan, cx))
    .child("Start");
  const head = h_flex()
    .gap(8)
    .items_start()
    .px(14)
    .py(9)
    .hover((s) => s.bg(t.hover))
    .child(label)
    .child(start);
  const box = v_flex().id(`plan-box-${plan.file}`).border_b(1).border_color(t.border).child(head);
  if (!open) return box;
  return box.child(
    v_flex()
      .gap(8)
      .pl(30)
      .pr(14)
      .pb(10)
      .text_size(SIZE.body)
      .text_color(t.muted)
      .children(
        questions.map((question, i) =>
          h_flex()
            .id(`q-${plan.file}-${i}`)
            .gap(8)
            .items_start()
            .child(div().text_color(t.dim).child("?"))
            .child(div().flex_1().min_w(0).child(question)),
        ),
      ),
  );
}
