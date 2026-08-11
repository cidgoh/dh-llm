import preprocessStr from '../../utils/preprocessing.js';

/**
 * Map a term to a controlled vocabulary using normalized exact matching.
 *
 * Normalization is handled by {@link preprocessStr}.
 * @param {string} inputTerm - The term to map.
 * @param {string[]} targetVocabulary - Controlled vocabulary entries to match
 *  against.
 * @returns {string} The matched vocabulary entry. If no match is found, the
 *  original term is returned unchanged.
 * @example
 * // Vocabulary: ['Heart Attack', 'Stroke']
 * normalizedExactMap(' heart attack ', ['Heart Attack', 'Stroke']);
 * // => 'Heart Attack'
 *
 * normalizedExactMap('cancer', ['Heart Attack', 'Stroke']);
 * // => 'cancer'
 */
const normalizedExactMap = (inputTerm, targetVocabulary) => {
  const normalizedInput = preprocessStr(inputTerm);
  const mappedIndex = targetVocabulary.findIndex(
    (v) => preprocessStr(v) === normalizedInput
  );
  return mappedIndex !== -1 ? targetVocabulary[mappedIndex] : inputTerm;
};

export default normalizedExactMap;
