import RBO from 'rbo';
import Types from '../../../src/types.js';

/**
 * Extracts {@link Types.MappingEvaluationResultComparableOutput} values from
 * {@link Types.MappingEvaluationResult}.
 * @param {Types.MappingEvaluationResult} mappingEvaluationResult - Validated
 * MappingEvaluationResult object.
 * @returns {Types.MappingEvaluationResultComparableOutput[]}
 * Array of MappingEvaluationResultComparableOutput values, preserving the
 * original order of categories and results.
 */
const extractComparableOutputs = (mappingEvaluationResult) =>
  mappingEvaluationResult.flatMap((categoryBlock) =>
    categoryBlock.results.map((result) => ({
      category: categoryBlock.category,
      input: result.input,
      output: result.output,
    }))
  );

/**
 * Validates that the received and expected
 * {@link Types.MappingEvaluationResult} objects have the same structure and
 * ordering, so they can be compared element-by-element.
 * @param {Types.MappingEvaluationResult} received
 * Actual results from the matcher.
 * @param {Types.MappingEvaluationResult} expected
 * Expected results from the matcher.
 * @throws {Error}
 * If the structures differ (category order, inputs, lengths, etc.)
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
 * Computes RBO scores for pairs of
 * {@link Types.MappingEvaluationResultComparableOutput}, used by the matcher to
 * determine if the received output matches the expected output. Assumes
 * comparable output structures have already been validated.
 * @param {Types.MappingEvaluationResultComparableOutput[]} received
 *  MappingEvaluationResultComparableOutput values from the received
 *  MappingEvaluationResult.
 * @param {Types.MappingEvaluationResultComparableOutput[]} expected
 *  MappingEvaluationResultComparableOutput values from the expected
 *  MappingEvaluationResult.
 * @param {number} [p]
 *  RBO weighting parameter.
 * @returns {Types.RBOScoreRecord[]}
 *  RBO scores with their corresponding received and expected outputs.
 */
const computeRBOScores = (received, expected, p = 0.9) =>
  received.map((receivedItem, index) => {
    const rbo = new RBO(p);
    return {
      category: receivedItem.category,
      input: receivedItem.input,
      score: rbo.calculate(receivedItem.output, expected[index].output),
      received: receivedItem.output,
      expected: expected[index].output,
    };
  });

/**
 * Formats a list of {@link Types.RBOScoreRecord} into a human-readable diff.
 * Scores are formatted to two decimal places.
 * @param {Types.RBOScoreRecord[]} rboScoreRecords
 *  List of RBOScoreRecord values.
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
 * Compares two {@link Types.MappingEvaluationResult} using RBO and returns a
 * Jest matcher result. This is intended for "snapshot-like" comparisons where
 * ranking order may vary, so a strict equality snapshot would be too brittle.
 *
 * Validation is performed first. If the received and expected structures
 * differ, the function returns `pass: false` and includes the validation error
 * message.
 * @param {Types.MappingEvaluationResult} received
 *  The actual results to validate.
 * @param {Types.MappingEvaluationResult} expected
 *  The expected snapshot results.
 * @param {number} [threshold]
 *  Minimum RBO score required for each comparison to pass (0–1).
 * @param {number} [p]
 *  RBO weighting parameter controlling top-weighted emphasis (0–1).
 * @returns {{ pass: boolean, message: () => string }}
 *  Jest matcher result object. `pass` is true only if all comparisons meet the
 *  threshold and validation passes. If validation fails, `pass` is false and
 *  `message()` contains the error.
 */
const toMatchRBOSnapshot = (received, expected, threshold = 0.7, p = 0.98) => {
  try {
    validateStructureAndOrder(received, expected);

    const receivedComparable = extractComparableOutputs(received);
    const expectedComparable = extractComparableOutputs(expected);

    const rboScoreRecords = computeRBOScores(
      receivedComparable,
      expectedComparable,
      p
    );

    const failingRecords = rboScoreRecords.filter(
      (record) => record.score < threshold
    );

    if (failingRecords.length === 0) {
      return {
        pass: true,
        // eslint-disable-next-line
        message: () => '',
      };
    }

    const diffLines = formatRBODiffs(failingRecords);

    return {
      pass: false,
      // eslint-disable-next-line
      message: () =>
        [
          `RBO snapshot mismatch (${failingRecords.length} failing comparison${
            failingRecords.length > 1 ? 's' : ''
          }):`,
          '',
          ...diffLines,
        ].join('\n'),
    };
  } catch (error) {
    return {
      pass: false,
      // eslint-disable-next-line
      message: () =>
        'RBO snapshot comparison failed due to invalid structure:' +
        `\n\n${error.message}`,
    };
  }
};

export {
  computeRBOScores,
  extractComparableOutputs,
  formatRBODiffs,
  validateStructureAndOrder,
};

export default toMatchRBOSnapshot;
