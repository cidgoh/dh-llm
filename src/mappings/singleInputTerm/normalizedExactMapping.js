import Types from '../../types.js';
import preprocessStr from '../../utils/preprocessStr.js';

/**
 * Transform a [MappingRequest]{@link Types.MappingRequest} into a
 * [MappingResult]{@link Types.MappingResult} using normalized exact mapping.
 *
 * Normalization prior to mapping is handled by {@link preprocessStr}. This
 * function assumes `MappingRequest.targetTerms` does not contain terms that
 * normalize to the same value.
 * @param {Types.MappingRequest} mappingRequest - `MappingRequest` input.
 * @returns {Types.MappingResult} `MappingResult` output.
 * @example
 * const mappingRequest = {
 *  fieldName: 'medical_condition',
 *  fieldDescription: 'Medical condition reported for the patient.',
 *  inputTerms: [' heart attack ', 'cancer'],
 *  targetTerms: ['Heart Attack', 'Stroke'],
 *  };
 * normalizedExactMap(mappingRequest);
 *  // {' heart attack ': ['Heart Attack'], cancer: []}
 */
const normalizedExactMap = (mappingRequest) => {
  const { inputTerms, targetTerms } = mappingRequest;
  const normalizedTargetTermsMap = new Map(
    targetTerms.map((term) => [preprocessStr(term), term])
  );
  return Object.fromEntries(
    inputTerms.map((inputTerm) => {
      const normalizedInputTerm = preprocessStr(inputTerm);
      const mappedTerm = normalizedTargetTermsMap.get(normalizedInputTerm);
      return [inputTerm, mappedTerm !== undefined ? [mappedTerm] : []];
    })
  );
};

export default normalizedExactMap;
