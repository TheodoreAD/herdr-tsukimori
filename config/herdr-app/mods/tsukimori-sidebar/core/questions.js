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
/** About what a line of the card holds and how high it is: an estimate, and the card scrolls when it is short. */
const LINE_CHARS = 52;
const LINE_HEIGHT = 18;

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

/**
 * @param {readonly Question[]} questions
 * @returns {boolean} whether work stands still for one of them
 */
export function holdsUp(questions) {
  return questions.some((question) => question.blocks !== null);
}

/**
 * @param {string} status
 * @param {readonly Question[]} questions what the session asked
 * @returns {string} the state its creature shows: a session at rest whose question holds up work needs the user
 */
export function shownStatus(status, questions) {
  return (status === "idle" || status === "done") && holdsUp(questions) ? "blocked" : status;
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
    question.address === null ? `From ${from}. ${endedNote(question)}` : `From ${from}`,
  ].join("\n");
}

/**
 * @param {Question} question
 * @returns {number} the height to open its card with, in px
 */
export function cardHeight(question) {
  const { blocks, otherwise, file, from } = question;
  const paragraphs = [
    question.title,
    question.text,
    ...choiceLines(question),
    blocks,
    otherwise,
    file,
    from,
    question.address === null ? endedNote(question) : null,
  ].filter((line) => line !== null);
  const lines = paragraphs.reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / LINE_CHARS)), 0);
  // Padding, the gaps between the blocks, and the button.
  return Math.min(CARD_MAX_HEIGHT, Math.max(CARD_MIN_HEIGHT, 90 + lines * LINE_HEIGHT));
}
