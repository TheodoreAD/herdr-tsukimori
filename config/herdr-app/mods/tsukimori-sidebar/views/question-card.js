// The whole of one question, in a popup that is another copy of this mod. It shares no memory with the list,
// so it is handed the question and where its session is as props. Escape closes it (Herdr does that).

import { v_flex } from "gpui-base";
import { div } from "gpui-kit";
import { formatAge } from "../core/agents.js";
import { isRecord, textOrNull } from "../core/json.js";
import {
  askedWhere,
  BUTTON_PADDING,
  CARD_GAP,
  CARD_PADDING,
  CHOICE_GAP,
  choiceLines,
  dismiss,
  endedNote,
  NO_ANSWER,
  placeQuestions,
} from "../core/questions.js";
import { DISMISSED_KEY, QUESTIONS_KEY } from "../flows/keys.js";
import { showSession, targetOf } from "../flows/show.js";
import { TEXT } from "./ui.js";

/** @import { AsyncContext, Context, Element } from "gpui-kit" */
/** @import { Question } from "../core/questions.js" */
/** @import { Host } from "../flows/host-type.js" */
/** @import { Target } from "../flows/show.js" */

export class QuestionCard {
  /** @param {Host} host */
  constructor(host) {
    this.host = host;
    const given = host.props();
    const asked = isRecord(given.question) ? given.question : {};
    const address = textOrNull(asked.address);
    const placed = placeQuestions([asked], new Set(address === null ? [] : [address]));
    /** @type {Question | null} */
    this.question = (address === null ? placed.ended : placed.bySession.get(address))?.[0] ?? null;
    /** @type {Target | null} */
    this.target = targetOf(given.target);
    this.overlay = textOrNull(given.overlay);
  }

  /** @param {AsyncContext} _cx */
  init(_cx) {}

  go() {
    if (this.overlay !== null) this.host.closeOverlay(this.overlay);
    if (this.target !== null) showSession(this.host, this.target);
  }

  /** The question needs no answer. It leaves the lists at once; herdr-sessions leaves it out from then on. */
  dismiss() {
    const { host, question } = this;
    if (this.overlay !== null) host.closeOverlay(this.overlay);
    if (question === null) return;
    const { published, dismissed } = dismiss(question.id, host.shared(QUESTIONS_KEY), host.shared(DISMISSED_KEY));
    host.setShared(DISMISSED_KEY, dismissed);
    host.setShared(QUESTIONS_KEY, published);
  }

  /**
   * @param {Context} _cx
   * @returns {Element}
   */
  render(_cx) {
    const t = this.host.theme();
    const card = v_flex()
      .id("question-card")
      .size_full()
      .min_h(0)
      .p(CARD_PADDING)
      .gap(CARD_GAP)
      .overflow_y_scroll()
      .bg(t.popover)
      .text_size(TEXT.body)
      .text_color(t.foreground);
    const { question } = this;
    if (question === null) return card;
    const line = () => div().w_full().min_w(0).flex_none();
    const { title, text, blocks, otherwise, file, at } = question;
    const choices = choiceLines(question);
    if (title !== null) card.child(line().font_medium().child(title));
    card.child(line().child(text));
    if (blocks !== null)
      card.child(
        line()
          .text_color(t.blocked ?? t.foreground)
          .child(`Holds up: ${blocks}`),
      );
    if (choices.length > 0) {
      card.child(
        v_flex()
          .flex_none()
          .gap(CHOICE_GAP)
          .children(choices.map((choice) => line().child(choice))),
      );
    }
    if (otherwise !== null) card.child(line().text_color(t.muted).child(`Without an answer: ${otherwise}`));
    if (file !== null) card.child(line().text_color(t.muted).child(`Details: ${file}`));
    const age = at === null ? "" : `, ${formatAge(this.host.now() - at)} ago`;
    card.child(
      line()
        .text_size(TEXT.label)
        .text_color(t.dim)
        .child(`${askedWhere(question)}${age}`),
    );
    if (this.target === null) return card.child(line().text_color(t.muted).child(endedNote(question)));
    const button = (/** @type {string} */ id, /** @type {string} */ label, /** @type {() => void} */ onClick) =>
      div()
        .id(id)
        .flex_none()
        .px(10)
        .py(BUTTON_PADDING)
        .rounded(6)
        .flex()
        .justify_center()
        .cursor_pointer()
        .bg(t.selected)
        .hover((s) => s.bg(t.hover))
        .on_click(onClick)
        .child(label);
    card.child(button("question-go", "Go to the session", () => this.go()));
    // One on the user's list is settled by an agent, which may be waiting for it.
    return card.when(question.reply, (el) => el.child(button("question-dismiss", NO_ANSWER, () => this.dismiss())));
  }
}
