// What waits for the person, in the order the keys go through it, and what they put off. An entry is a question,
// as herdr-sessions published it, or an agent's own dialog, which nobody can read from here. Pure.

import { waitsForUser } from "../shared/waiting.js";
import { isRecord, textOrNull } from "./meadow.js";

/** @import { Grove, Session } from "./meadow.js" */

/**
 * @typedef {object} Entry
 * @property {string} key what it is put off by: the question's id, or the session with a dialog
 * @property {Session} session
 * @property {boolean} dialog
 * @property {string} title
 * @property {string | null} text the whole question, where the title is not all of it
 * @property {string | null} blocks the work that stands still until it is answered
 * @property {number | null} at when it was asked, epoch milliseconds
 */

/** How many put off questions are remembered: the oldest have long been answered. */
const KEPT = 50;
const MINUTE = 60_000;

/** @param {Session} session */
const dialogKey = (session) => `dialog:${session.address}`;

/**
 * Everything that waits, put off or not: what holds up work first, then the oldest.
 * @param {readonly Grove[]} groves
 * @param {unknown} published the open questions
 * @returns {Entry[]}
 */
export function entries(groves, published) {
  const asked = (Array.isArray(published) ? published : []).filter(isRecord);
  return groves
    .flatMap((grove) => grove.sessions)
    .flatMap((session) => {
      const mine = asked.filter((one) => one.address === session.address);
      /** @type {Entry[]} */
      const found = [];
      if (session.dialog)
        found.push({
          key: dialogKey(session),
          session,
          dialog: true,
          title: "A dialog waits in its terminal",
          text: null,
          blocks: "its own work",
          at: null,
        });
      for (const one of mine) {
        const [id, text] = [textOrNull(one.id), textOrNull(one.text)];
        if (id === null || text === null || !(session.status === "blocked" || waitsForUser(session.status, [one])))
          continue;
        const title = textOrNull(one.title);
        found.push({
          key: id,
          session,
          dialog: false,
          title: title ?? text,
          text: title === null || title === text ? null : text, // a reply's last question is its own title
          blocks: textOrNull(one.blocks),
          at: typeof one.at === "number" ? one.at : null,
        });
      }
      return found;
    })
    .toSorted((a, b) => Number(a.blocks === null) - Number(b.blocks === null) || (a.at ?? 0) - (b.at ?? 0));
}

/**
 * The entry after the one with `key`, round and round; the first one when that is gone.
 * @param {readonly Entry[]} open
 * @param {string | null} key
 * @param {1 | -1} [step]
 * @returns {Entry | null}
 */
export function following(open, key, step = 1) {
  const at = open.findIndex((one) => one.key === key);
  if (at < 0) return open.at(step > 0 ? 0 : -1) ?? null;
  return open[(at + step + open.length) % open.length] ?? null;
}

/** @param {unknown} said @returns {string[]} the ids of the questions put off */
export const putOffIds = (said) => (Array.isArray(said) ? said.filter((one) => typeof one === "string") : []);

/** @param {unknown} said @param {string} id @returns {string[]} with this one too */
export const withPutOff = (said, id) => [...putOffIds(said).filter((one) => one !== id), id].slice(-KEPT);

/** @param {number} ms @returns {string} how long ago, in one unit */
export function ago(ms) {
  const minutes = Math.max(0, Math.floor(ms / MINUTE));
  if (minutes < 60) return `${minutes}m`;
  return minutes < 24 * 60 ? `${Math.floor(minutes / 60)}h` : `${Math.floor(minutes / (24 * 60))}d`;
}
