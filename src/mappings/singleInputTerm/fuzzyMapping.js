import Fuse from 'fuse.js';
import Types from '../../types.js';
import preprocessStr from '../../utils/preprocessing.js';

/**
 * Transform a [MappingRequest]{@link Types.MappingRequest} into a
 * [MappingResult]{@link Types.MappingResult} using fuzzy mapping.
 *
 * Normalization prior to mapping is handled by {@link preprocessStr}. This
 * function assumes `MappingRequest.targetTerms` does not contain terms that
 * normalize to the same value.
 * @param {Types.MappingRequest} mappingRequest
 *  `MappingRequest` input.
 * @param {number} [topN]
 *  Maximum number of mapping candidates to return for each input term.
 * @returns {Types.MappingResult}
 *  `MappingResult` output.
 */
const fuzzyMap = (mappingRequest, topN = 5) => {
  const { inputTerms, targetTerms } = mappingRequest;
  const normalizedTargetTermsMap = new Map(
    targetTerms.map((term) => [preprocessStr(term), term])
  );
  const fuse = new Fuse([...normalizedTargetTermsMap.keys()], {
    threshold: 0.5,
  });
  return Object.fromEntries(
    inputTerms.map((inputTerm) => {
      const mappedTerms = fuse.search(preprocessStr(inputTerm));
      return [
        inputTerm,
        mappedTerms
          .slice(0, topN)
          .map((r) => normalizedTargetTermsMap.get(r.item)),
      ];
    })
  );
};

export default fuzzyMap;
