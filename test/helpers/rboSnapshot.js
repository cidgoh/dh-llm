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
 * Validates that the received and expected MappingTermsResults objects have the
 * same structure and ordering, so they can be compared element-by-element.
 * @param {Types.MappingTermsResults} received
 *  Actual results from the matcher.
 * @param {Types.MappingTermsResults} expected
 *  Expected results from the matcher.
 * @throws {Error}
 *  If the structures differ (category order, inputs, lengths, etc.)
 */
const validateStructureAndOrder = (received, expected) => {
  if (received.length !== expected.length) {
    throw new Error('Category count mismatch');
  }

  for (let i = 0; i < received.length; i += 1) {
    const receivedCategory = received[i];
    const expectedCategory = expected[i];

    if (receivedCategory.category !== expectedCategory.category) {
      throw new Error(`Category mismatch at index ${i}`);
    }

    if (receivedCategory.results.length !== expectedCategory.results.length) {
      throw new Error(
        `Results length mismatch for category "${receivedCategory.category}"`
      );
    }

    for (let j = 0; j < receivedCategory.results.length; j += 1) {
      const receivedResult = receivedCategory.results[j];
      const expectedResult = expectedCategory.results[j];

      if (receivedResult.input !== expectedResult.input) {
        throw new Error(
          `Input mismatch for category "${receivedCategory.category}" ` +
            `at result index ${j}`
        );
      }
    }
  }
};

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

export { extractComparableOutputs, validateStructureAndOrder };

export default toMatchRBOSnapshot;
