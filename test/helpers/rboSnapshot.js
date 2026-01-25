import Types from '../../src/types';

/**
 * Extracts comparable outputs for RBO comparison.
 * @param {Types.MappingTermsResults} mappingTermsResults - Validated
 *  MappingTermsResults object to extract outputs from.
 * @returns {Array<{ category: string, input: string, output: string[] }>}
 *  A flat array of comparable records, preserving the original order of
 *  categories and results.
 */
const extractComparableOutputs = (mappingTermsResults) =>
  mappingTermsResults.flatMap((categoryBlock) =>
    categoryBlock.results.map((result) => ({
      category: categoryBlock.category,
      input: result.input,
      output: result.output,
    }))
  );

/**
 * TODO
 * @param {Types.MappingTermsResults} received - TODO
 * @param {Types.MappingTermsResults} expected - TODO
 * @param {number} threshold - A value between 0 and 1 that is the minimum RBO
 *  score required for a comparison to pass.
 * @param {number} p - A value between 0 and 1 that controls how top-weighted
 *  the RBO score is.
 * @returns {{ pass: boolean, message: () => string }} TODO
 */
// TODO remove
// eslint-disable-next-line no-unused-vars
const toMatchRBOSnapshot = (received, expected, threshold = 0.7, p = 0.9) => ({
  pass: false,
  // TODO remove
  // eslint-disable-next-line
  message: () => '',
});

export { extractComparableOutputs };

export default toMatchRBOSnapshot;
