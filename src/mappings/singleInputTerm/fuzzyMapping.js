import Fuse from 'fuse.js';
import preprocessStr from '../../utils/preprocessing';

/**
 * Map a term to a controlled vocabulary using fuzzy matching.
 *
 * The term and vocabulary entries are normalized with {@link preprocessStr}
 * before fuzzy comparison.
 * @param {string} inputTerm - The term to map.
 * @param {string[]} targetVocabulary - Controlled vocabulary entries to match
 *  against.
 * @returns {string} The best matched vocabulary entry. If no match is found,
 *  the original term is returned unchanged.
 */
const fuzzyMap = (inputTerm, targetVocabulary) => {
  const normalizedInput = preprocessStr(inputTerm);

  const items = targetVocabulary.map((v) => ({
    original: v,
    normalized: preprocessStr(v),
  }));

  const fuse = new Fuse(items, {
    keys: ['normalized'],
    threshold: 0.5,
  });

  const [bestMatch] = fuse.search(normalizedInput);

  return bestMatch ? bestMatch.item.original : inputTerm;
};

export default fuzzyMap;
