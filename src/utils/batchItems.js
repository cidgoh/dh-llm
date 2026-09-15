/**
 * Splits a list of items into sequential batches of a specified maximum size.
 * Items retain their original order, and the final batch may contain fewer
 * than `batchSize` items.
 * @template T
 * @param {T[]} items
 * Items to split into batches.
 * @param {number} batchSize
 * Maximum number of items per batch. Must be a positive integer.
 * @returns {T[][]}
 * List of item batches.
 * @throws {TypeError}
 * If `batchSize` is not a positive integer.
 */
const batchItems = (items, batchSize) => {
  if (!Number.isInteger(batchSize) || batchSize <= 0) {
    throw new TypeError('[batchItems] batchSize must be a positive integer');
  }
  return Array.from({ length: Math.ceil(items.length / batchSize) }, (_, i) =>
    items.slice(i * batchSize, (i + 1) * batchSize)
  );
};

export default batchItems;
