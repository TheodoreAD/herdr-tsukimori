// The shapes the views draw: what the service answers (flows/service.js). Types only.

/** The panel's colours: `theme()` from Herdr, a `#rrggbb` string for each name. */
/** @typedef {Record<string, `#${string}`>} Theme */

/**
 * An open plan.
 * @typedef {object} Plan
 * @property {string} path
 * @property {string} file
 * @property {string} title
 * @property {string} status
 * @property {string | null} created
 * @property {string | null} updated
 * @property {string | null} where
 * @property {number} questions
 * @property {string[]} open_questions
 */

/** A plan that is done. */
/** @typedef {{ file: string, title: string, status: string, finished: string | null }} FinishedPlan */

/** @typedef {{ counts: Record<string, number>, plans: Plan[], finished?: FinishedPlan[] }} Plans */

export {};
