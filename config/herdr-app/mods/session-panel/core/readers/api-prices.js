// What a call to one of OpenAI's or Google's models costs at the API's list prices. A subscription is not billed this way; it is
// what makes one turn comparable with another, whatever model and program did it (core/usage.js does the same for
// Claude's).

// USD per million tokens: input, read from the cache, output, at standard speed. From
// developers.openai.com/api/docs/pricing on 2026-12-23 and ai.google.dev/gemini-api/docs/pricing on 2026-12-20.
/** @type {Readonly<Record<string, readonly [number, number, number]>>} */
const PRICES = {
  "gpt-6.3-astra": [8, 0.4, 40],
  "gpt-6.2-astra": [8, 0.4, 40],
  "gpt-6-astra": [10, 1, 50],
  "gpt-6.2-sol": [2, 0.1, 10],
  "gpt-6.1-sol": [2, 0.1, 10],
  "gpt-6-sol": [2, 0.2, 10],
  "gpt-6.1-terra": [1, 0.05, 5],
  "gpt-6-luna": [0.1, 0.01, 0.5],
  "gpt-5.6-sol": [5, 0.5, 30],
  "gpt-5.6-terra": [2, 0.2, 12],
  "gpt-5.6-luna": [0.2, 0.02, 1.2],
  "gpt-5.5": [5, 0.5, 30],
  "gpt-5.4": [2.5, 0.25, 15],
  "gemini-4-carbon": [4, 0.2, 20],
  "gemini-4-neon": [3, 0.15, 15],
  "gemini-4-hydrogen": [1.5, 0.075, 7.5],
  "gemini-helium": [1.5, 0.075, 7.5],
  "gemini-3.5-flash-lite": [0.3, 0.03, 2.5],
};
/** What a model costs, in the four steps of the creatures (shared/creature.js). */
/** @typedef {"small" | "medium" | "high" | "toughest"} Step */

/** @type {readonly (readonly [Step, number])[]} the most USD per million tokens of output in each step. Between what
 *   Haiku, Sonnet, Opus and Fable cost, which are the four */
const STEPS = [
  ["small", 7],
  ["medium", 17],
  ["high", 32],
  ["toughest", Number.POSITIVE_INFINITY],
];
/** A model without a price here whose name says that it is the cheap one of its family. */
const CHEAP = /(?:^|-)(?:flash|mini|nano|lite)(?:-|$)/u;

const WRITE = 1.25; // times the input price, to write to OpenAI's cache; Antigravity says nothing of writing to Google's
const LONG_CONTEXT = 272_000; // input tokens past which OpenAI takes twice as much, and half as much again for output

/**
 * @param {string} model
 * @param {{ in: number, write: number, read: number, out: number }} tokens of one call
 * @returns {number} USD, 0 for a model whose price is not known
 */
export function apiPrice(model, tokens) {
  const prices = Object.hasOwn(PRICES, model) ? PRICES[model] : undefined;
  if (prices === undefined) return 0;
  const [fresh, cached, out] = prices;
  const long = model.startsWith("gpt-") && tokens.in + tokens.write + tokens.read > LONG_CONTEXT;
  const read = (tokens.in + tokens.write * WRITE) * fresh + tokens.read * cached;
  return (read * (long ? 2 : 1) + tokens.out * out * (long ? 1.5 : 1)) / 1_000_000;
}

/**
 * @param {string} model
 * @returns {Step | null} null when nothing says what it costs
 */
export function priceStep(model) {
  const out = Object.hasOwn(PRICES, model) ? PRICES[model]?.[2] : undefined;
  if (out === undefined) return CHEAP.test(model) ? "small" : null;
  return STEPS.find(([, most]) => out <= most)?.[0] ?? null;
}
