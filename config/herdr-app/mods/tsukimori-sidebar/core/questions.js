// The questions agents put on the user's list, as the sidebar shows them: each belongs to the session that
// asked it, and those whose session is not on screen are kept together. herdr-sessions publishes them in the
// order they are drawn: those that hold up work first, then the oldest.

import { isRecord, textOrNull, uniqueStrings } from "./json.js";

/**
 * @typedef {object} Question
 * @property {string} id
 * @property {string | null} title a few words; a row shows the text without one
 * @property {string} text
 * @property {string[]} choices
 * @property {number | null} recommended the number of a choice, from 1
 * @property {string | null} blocks the work that stands still until it is answered
 * @property {string | null} otherwise what happens without an answer
 * @property {string | null} file where the details are
 * @property {string} from who asked
 * @property {number | null} at epoch ms
 * @property {string | null} address the session that asked; null when it is not on screen
 * @property {boolean} reply whether it closed a session's last reply, and is on nobody's list
 */

/**
 * @typedef {object} PlacedQuestions
 * @property {ReadonlyMap<string, Question[]>} bySession by the address of the session on screen that asked
 * @property {Question[]} ended those whose session is not on screen
 */

/** The width of the card that shows a whole question, in px. */
export const CARD_WIDTH = 380;
const CARD_MIN_HEIGHT = 140;
const CARD_MAX_HEIGHT = 520;
/** What the card is made of, in px. */
export const CARD_PADDING = 14;
export const CARD_GAP = 8;
export const CHOICE_GAP = 3;
export const BUTTON_PADDING = 5;
/** The button that dismisses a question. */
export const NO_ANSWER = "No answer needed";
/** How high a line of the card is, and about how many characters it holds; the card scrolls when that is wrong. */
const LINE_HEIGHT = 20;
const LINE_CHARS = 52;

/**
 * @param {unknown} asked one question, as herdr-sessions published it
 * @param {ReadonlySet<string>} open the addresses of the sessions on screen
 * @returns {Question | null} null for something that is no question
 */
function questionFrom(asked, open) {
  if (!isRecord(asked)) return null;
  const id = textOrNull(asked.id);
  const text = textOrNull(asked.text);
  if (id === null || text === null) return null;
  const said = textOrNull(asked.address);
  const choices = uniqueStrings(asked.choices);
  return {
    id,
    title: textOrNull(asked.title),
    text,
    choices,
    recommended: typeof asked.recommended === "number" ? asked.recommended : null,
    blocks: textOrNull(asked.blocks),
    otherwise: textOrNull(asked.otherwise),
    file: textOrNull(asked.file),
    from: textOrNull(asked.from) ?? "an agent",
    at: typeof asked.at === "number" ? asked.at : null,
    address: said !== null && open.has(said) ? said : null,
    reply: asked.reply === true,
  };
}

/**
 * @param {unknown} published the questions, in their order
 * @param {ReadonlySet<string>} open the addresses of the sessions on screen
 * @returns {PlacedQuestions}
 */
export function placeQuestions(published, open) {
  /** @type {Map<string, Question[]>} */
  const bySession = new Map();
  /** @type {Question[]} */
  const ended = [];
  for (const asked of Array.isArray(published) ? published : []) {
    const question = questionFrom(asked, open);
    if (question === null) continue;
    if (question.address === null) ended.push(question);
    else bySession.set(question.address, [...(bySession.get(question.address) ?? []), question]);
  }
  return { bySession, ended };
}

/** How many ids of dismissed questions are kept: the oldest are of replies long since answered. */
const DISMISSED_KEPT = 50;

/**
 * What is left once a question needs no answer.
 * @param {string} id
 * @param {unknown} published the open questions
 * @param {unknown} dismissed the ids dismissed before
 * @returns {{ published: unknown[], dismissed: string[] }}
 */
export function dismiss(id, published, dismissed) {
  return {
    published: (Array.isArray(published) ? published : []).filter((one) => !isRecord(one) || one.id !== id),
    dismissed: [...uniqueStrings(dismissed).filter((one) => one !== id), id].slice(-DISMISSED_KEPT),
  };
}

/**
 * @param {Question} question
 * @returns {string} where it comes from
 */
export function askedWhere({ reply, from }) {
  return reply ? "At the end of its last reply" : `Asked by ${from}`;
}

/**
 * @param {Question} question
 * @returns {string[]} its choices, numbered, with the recommended one marked
 */
export function choiceLines(question) {
  return question.choices.map(
    (choice, n) => `${n + 1}. ${choice}${question.recommended === n + 1 ? " (recommended)" : ""}`,
  );
}

/**
 * @param {Question} question
 * @returns {string} how to answer a question whose session is gone
 */
export function endedNote(question) {
  return `Its session has ended. Answer ${question.id} in any session.`;
}

/**
 * @param {Question} question
 * @returns {string} everything about it, for the tooltip of its row
 */
export function tooltipOf(question) {
  const { blocks, otherwise, file, from } = question;
  return [
    question.text,
    ...choiceLines(question),
    ...(blocks === null ? [] : [`Holds up: ${blocks}`]),
    ...(otherwise === null ? [] : [`Without an answer: ${otherwise}`]),
    ...(file === null ? [] : [`Details: ${file}`]),
    ...(question.address === null
      ? [`From ${from}. ${endedNote(question)}`]
      : [question.reply ? askedWhere(question) : `From ${from}`]),
  ].join("\n");
}

/**
 * @param {Question} question
 * @returns {number} the height to open its card with, in px: what views/question-card.js draws, line by line
 */
export function cardHeight(question) {
  const { title, text, blocks, otherwise, file } = question;
  const lines = (/** @type {string} */ words) => Math.max(1, Math.ceil(words.length / LINE_CHARS));
  const choices = choiceLines(question);
  const paragraphs = [
    ...(title === null ? [] : [title]),
    text,
    ...(blocks === null ? [] : [`Holds up: ${blocks}`]),
    ...(otherwise === null ? [] : [`Without an answer: ${otherwise}`]),
    ...(file === null ? [] : [`Details: ${file}`]),
    `${askedWhere(question)}, 10m ago`,
    // The button is a line with its own padding.
    question.address === null ? endedNote(question) : "Go to the session",
    ...(question.reply ? [NO_ANSWER] : []),
  ];
  const height =
    2 * CARD_PADDING +
    paragraphs.reduce((sum, words) => sum + lines(words) * LINE_HEIGHT + CARD_GAP, 0) +
    choices.reduce((sum, words) => sum + lines(words) * LINE_HEIGHT + CHOICE_GAP, 0) +
    (choices.length > 0 ? CARD_GAP : 0) +
    (question.reply ? 4 : 2) * BUTTON_PADDING;
  return Math.min(CARD_MAX_HEIGHT, Math.max(CARD_MIN_HEIGHT, height));
}
