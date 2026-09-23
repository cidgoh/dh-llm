import MappingTermsResultsSchema from '../schemas/mappingTermsResultsSchema.zod.js';
import Types from '../types.js';

/**
 * Given a [MappingTerms]{@link Types.MappingTerms} object, convert a
 * corresponding [MappingResult]{@link Types.MappingResult} object to a
 * [MappingTermResult]{@link Types.MappingTermsResults} object.
 * @param {Types.MappingTerms} mappingTerms MappingTerms input.
 * @param {Types.MappingResult} mappingResult MappingResult input.
 * @returns {Types.MappingTermsResults} MappingTermsResults output.
 */
const mappingTermsResultsFromMappingResult = (mappingTerms, mappingResult) => {
  const results = Object.entries(mappingTerms.terms)
    .sort()
    .map(([category, inputTerms]) => ({
      category,
      results: inputTerms.map((input) => {
        const output = mappingResult[input]?.length
          ? mappingResult[input]
          : [input];

        return {
          input,
          output,
          transformed: output[0] !== input,
        };
      }),
    }));

  return MappingTermsResultsSchema.parse(results);
};

export default mappingTermsResultsFromMappingResult;
