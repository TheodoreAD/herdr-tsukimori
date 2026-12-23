// Copy of shared/remembered.js: edit the source, then run `inv herdr.sync-shared`

// Answers that stay good for a while, kept by the one who asks.

/** @typedef {{ memo: Map<string, { at: number, value: unknown }> }} Memory */

/**
 * The answer made by `make`, kept for `ttlMs`, and shared by those who ask while it is being made. A call that
 * throws keeps nothing.
 * @template T
 * @param {Memory} memory
 * @param {number} now epoch milliseconds
 * @param {string} key
 * @param {number} ttlMs
 * @param {() => Promise<T>} make
 * @returns {Promise<T>}
 */
export async function remembered(memory, now, key, ttlMs, make) {
  const kept = memory.memo.get(key);
  if (kept !== undefined && now - kept.at < ttlMs) return /** @type {Promise<T>} */ (kept.value);
  // Kept before it is done, so that a second caller waits for it. One that never settles (a script the engine
  // ended) is replaced when its time is over.
  const value = make();
  const mine = { at: now, value };
  memory.memo.set(key, mine);
  try {
    return await value;
  } catch (error) {
    if (memory.memo.get(key) === mine) memory.memo.delete(key);
    throw error;
  }
}
