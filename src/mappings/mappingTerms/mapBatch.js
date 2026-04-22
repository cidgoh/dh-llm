import MappingTermsResultsSchema from '../../schemas/mappingTermsResultsSchema.zod';
import Types from '../../types';

/**
 * Maps all terms in `mappingTerms` using a single-term mapping function.
 *
 * This utility provides a standardized way to transform terms across the
 * `mappingTerms` categories, handling async mapping, fallback logic, and schema
 * validation. It ensures deterministic ordering of categories and terms,
 * and computes a `transformed` flag for each term.
 * @param {(term: string) => string[] | Promise<string[]>} singleInputTermFn
 *   Function that maps a single input term into an array of one or more output
 *   terms. Only the first outputted term is considered when determining if a
 *   transformation took place.
 * @param {Types.MappingTerms} mappingTerms MappingTerms with terms to map.
 * @returns {Promise<Types.MappingTermsResults>} Mapping results validated
 *  against the schema.
 * @example
 * const results = await mapBatch(async (term) => {
 * // Return array of mapped terms
 * return await someMappingFn(term);
 * }, mappingTerms);
 */
const mapBatch = async (singleInputTermFn, mappingTerms) => {
  // Sort for deterministic output
  const categoryEntries = Object.entries(mappingTerms.terms).sort();
  const results = await Promise.all(
    categoryEntries.map(async ([category, inputTerms]) => {
      const categoryResults = await Promise.all(
        inputTerms.map(async (inputTerm) => {
          try {
            const rawOutputArr = await singleInputTermFn(inputTerm);
            // filtered is an array of strings, or []
            const filtered = Array.isArray(rawOutputArr)
              ? // if condition is true: filter array and keep strings only
                rawOutputArr.filter((t) => typeof t === 'string')
              : // if condition is false: return empty array (length = 0)
                [];
            // outputArr is a non-empty array of strings, or [inputTerm]
            const outputArr =
              filtered.length > 0
                ? // if condition is true: outputArr = filtered
                  filtered
                : // if condition is false: fallback to [inputTerm]
                  [inputTerm];
            return {
              input: inputTerm,
              output: outputArr,
              transformed: outputArr[0] !== inputTerm,
            };
          } catch (err) {
            return {
              input: inputTerm,
              output: [inputTerm],
              transformed: false,
              error: err.message,
            };
          }
        })
      );

      return { category, results: categoryResults };
    })
  );

  return MappingTermsResultsSchema.parse(results);
};

export default mapBatch;
