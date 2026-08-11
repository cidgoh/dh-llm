import Fuse from 'fuse.js';
import preprocessStr from '../../utils/preprocessing.js';

/**
 * Map a term to a controlled vocabulary using fuzzy matching.
 *
 * The term and vocabulary entries are normalized with {@link preprocessStr}
 * before fuzzy comparison.
 * @param {string} inputTerm - The term to map.
 * @param {string[]} targetVocabulary - Controlled vocabulary entries to match
 *  against.
 *  @param {number} [topN] - How many top matches to return.
 *  @returns {string[]} Array of top matched vocabulary entries.
 *    If no match is found, returns an array containing the original term.
 */
const fuzzyMap = (inputTerm, targetVocabulary, topN = 5) => {
  const normalizedInput = preprocessStr(inputTerm);

  const items = targetVocabulary.map((v) => ({
    original: v,
    normalized: preprocessStr(v),
  }));

  const fuse = new Fuse(items, {
    keys: ['normalized'],
    threshold: 0.5,
  });

  const results = fuse.search(normalizedInput);

  if (!results.length) return [inputTerm];

  // Return top N matches as an array
  return results.slice(0, topN).map((r) => r.item.original);
};

export default fuzzyMap;
