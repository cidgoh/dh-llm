import MappingEvaluationResultSchema from '../schemas/mappingEvaluationResultSchema.zod.js';
import Types from '../types.js';

/**
 * Given a [MappingEvaluation]{@link Types.MappingEvaluation} object, convert a
 * corresponding [MappingResult]{@link Types.MappingResult} object to a
 * [MappingEvaluationResult]{@link Types.MappingEvaluationResult} object.
 * @param {Types.MappingEvaluation} mappingEvaluation MappingEvaluation input.
 * @param {Types.MappingResult} mappingResult MappingResult input.
 * @returns {Types.MappingEvaluationResult} MappingEvaluationResult output.
 */
const mappingEvaluationResultFromMappingResult = (
  mappingEvaluation,
  mappingResult
) => {
  const results = Object.entries(mappingEvaluation.terms)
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

  return MappingEvaluationResultSchema.parse(results);
};

export default mappingEvaluationResultFromMappingResult;
