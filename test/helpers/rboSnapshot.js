import RBO from 'rbo';
import Types from '../../src/types';

/**
 * Extracts comparable outputs for RBO comparison.
 * @param {Types.MappingTermsResults} mappingTermsResults - Validated
 *  MappingTermsResults object to extract outputs from.
 * @returns {Types.MappingTermsResultsComparableOutput[]}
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
 * Computes RBO scores for each comparable output pair, used by the matcher
 * to determine if the received output matches the expected output.
 * Assumes comparable output structures have already been validated.
 * @param {Types.MappingTermsResultsComparableOutput[]} received
 *  Flattened outputs extracted from the received MappingTermsResults.
 * @param {Types.MappingTermsResultsComparableOutput[]} expected
 *  Flattened outputs extracted from the expected MappingTermsResults.
 * @param {number} p
 *  RBO weighting parameter (default 0.9).
 * @returns {Types.RBOScoreRecord[]}
 *  RBO scores with their corresponding received and expected outputs.
 */
const computeRBOScores = (received, expected, p = 0.9) => {
  const rbo = new RBO(p);

  return received.map((receivedItem, index) => ({
    category: receivedItem.category,
    input: receivedItem.input,
    score: rbo.calculate(receivedItem.output, expected[index].output),
    received: receivedItem.output,
    expected: expected[index].output,
  }));
};

/**
 * Formats a list of RBO score records into a human-readable diff.
 * Scores are formatted to two decimal places.
 * @param {Types.RBOScoreRecord[]} rboScoreRecords
 *  Records containing category, input, score, and both received and expected
 *  outputs.
 * @returns {string[]}
 *  Formatted diff lines describing mismatches for the provided records.
 */
const formatRBODiffs = (rboScoreRecords) => {
  const lines = [];

  rboScoreRecords.forEach((record, index) => {
    lines.push(`Category: ${record.category}`);
    lines.push(`Input: ${record.input}`);
    lines.push(`Score: ${record.score.toFixed(2)}`);
    lines.push(`received: [${record.received.join(', ')}]`);
    lines.push(`expected: [${record.expected.join(', ')}]`);

    if (index < rboScoreRecords.length - 1) {
      lines.push('---');
    }
  });

  return lines;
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

export {
  computeRBOScores,
  extractComparableOutputs,
  formatRBODiffs,
  validateStructureAndOrder,
};

export default toMatchRBOSnapshot;
