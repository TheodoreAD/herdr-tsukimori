// What a call to one of OpenAI's models costs at the API's list prices. A subscription is not billed this way; it is
// what makes one turn comparable with another, whatever model and program did it (core/usage.js does the same for
// Claude's).

// USD per million tokens: input, read from the cache, output, from developers.openai.com/api/docs/pricing on
// 2026-12-23, standard speed. Writing to the cache is 1.25 times the input price.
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
};
const LONG_CONTEXT = 272_000; // input tokens past which a call costs twice as much, and its output half as much again

/**
 * @param {string} model
 * @param {{ in: number, write: number, read: number, out: number }} tokens of one call
 * @returns {number} USD, 0 for a model whose price is not known
 */
export function openaiPrice(model, tokens) {
  const prices = Object.hasOwn(PRICES, model) ? PRICES[model] : undefined;
  if (prices === undefined) return 0;
  const [fresh, cached, out] = prices;
  const long = tokens.in + tokens.write + tokens.read > LONG_CONTEXT;
  const read = (tokens.in + tokens.write * 1.25) * fresh + tokens.read * cached;
  return (read * (long ? 2 : 1) + tokens.out * out * (long ? 1.5 : 1)) / 1_000_000;
}
