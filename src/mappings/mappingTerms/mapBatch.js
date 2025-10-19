// eslint-disable-next-line max-len
import MappingTermsResultsSchema from '../../schemas/mappingTermsResultsSchema.zod';
import Types from '../../types';

/**
 * Maps all terms in `mappingTerms` using a single-term mapping function.
 *
 * Each input term is processed with `singleInputTermFn`, and the result
 * indicates whether it was transformed. Errors are captured per term.
 * @param {(term: string) => string[]} singleInputTermFn
 *   Function that maps a single input term into an array of one or more output
 *   terms. Only the first outputted term is considered when determining if a
 *   transformation took place.
 * @param {Types.MappingTerms} mappingTerms MappingTerms with terms to map.
 * @returns {Types.MappingTermsResults} Mapping results validated against the
 *  schema.
 */
const mapBatch = (singleInputTermFn, mappingTerms) =>
  MappingTermsResultsSchema.parse(
    Object.entries(mappingTerms.terms).map(([category, inputTerms]) => ({
      category,
      results: inputTerms.map((inputTerm) => {
        try {
          const rawOutputTerm = singleInputTermFn(inputTerm);
          // outputTerm is a non-empty array of strings, or [inputTerm]
          const outputTerm =
            Array.isArray(rawOutputTerm) && rawOutputTerm.length > 0
              ? rawOutputTerm.filter((t) => typeof t === 'string')
              : [inputTerm];
          return {
            input: inputTerm,
            output: outputTerm,
            // First output term same as inputTerm? No transformation
            transformed: outputTerm[0] !== inputTerm,
          };
        } catch (err) {
          // If singleInputTermFn throws err on failure to map
          return {
            input: inputTerm,
            output: [inputTerm],
            transformed: false,
            error: err.message,
          };
        }
      }),
    }))
  );

export default mapBatch;
