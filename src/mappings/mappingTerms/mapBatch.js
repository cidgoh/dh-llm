// eslint-disable-next-line max-len
import MappingTermsResultsSchema from '../../schemas/mappingTermsResultsSchema.zod';
import Types from '../../types';

/**
 * Maps all terms in `mappingTerms` using a single-term mapping function.
 *
 * Each input term is processed with `singleInputTermFn`, and the result
 * indicates whether it was transformed. Errors are captured per term.
 * @async
 * @param {(term: string) => string[] | Promise<string[]>} singleInputTermFn
 *   Function that maps a single input term into an array of one or more output
 *   terms. Only the first outputted term is considered when determining if a
 *   transformation took place.
 * @param {Types.MappingTerms} mappingTerms MappingTerms with terms to map.
 * @returns {Promise<Types.MappingTermsResults>} Mapping results validated
 *  against the schema.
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
            // outputArr is a non-empty array of strings, or [inputTerm]
            const outputArr =
              Array.isArray(rawOutputArr) && rawOutputArr.length > 0
                ? rawOutputArr.filter((t) => typeof t === 'string')
                : [inputTerm];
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
