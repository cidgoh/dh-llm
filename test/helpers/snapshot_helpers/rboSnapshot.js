import RBO from 'rbo';

/**
 * Validates that received and expected contain the same unique input terms.
 * Input ordering does not matter.
 * @param {{input: string, output: string[]}[]} received
 * Actual comparable outputs.
 * @param {{input: string, output: string[]}[]} expected
 * Expected comparable outputs.
 * @throws {Error} If inputs are duplicated or differ between results.
 */
const validateInputs = (received, expected) => {
  const receivedInputs = received.map(({ input }) => input);
  const expectedInputs = expected.map(({ input }) => input);

  if (receivedInputs.length !== expectedInputs.length) {
    throw new Error('Input count mismatch');
  }

  const expectedSet = new Set(expectedInputs);

  if (receivedInputs.some((input) => !expectedSet.has(input))) {
    throw new Error('Input mismatch');
  }
};

/**
 * Computes RBO scores for corresponding input terms.
 * Assumes inputs have already been validated.
 * @param {{input: string, output: string[]}[]} received
 * Actual comparable outputs.
 * @param {{input: string, output: string[]}[]} expected
 * Expected comparable outputs.
 * @param {number} [p]
 * RBO weighting parameter.
 * @returns {{input: string,
 *            score: number,
 *            received: string[],
 *            expected: string[]}[]}
 * RBO scores with their corresponding outputs.
 */
const computeRBOScores = (received, expected, p = 0.9) => {
  const expectedByInput = new Map(
    expected.map(({ input, output }) => [input, output])
  );

  return received.map(({ input, output }) => {
    const rbo = new RBO(p);
    const expectedOutput = expectedByInput.get(input);
    return {
      input,
      score: rbo.calculate(output, expectedOutput),
      received: output,
      expected: expectedOutput,
    };
  });
};

/**
 * Formats failing RBO comparisons into a human-readable diff.
 * Scores are formatted to two decimal places.
 * @param {{input: string,
 *          score: number,
 *          received: string[],
 *          expected: string[]}[]} rboScoreRecords
 * RBO score records.
 * @returns {string[]}
 * Formatted diff lines.
 */
const formatRBODiffs = (rboScoreRecords) => {
  const lines = [];

  rboScoreRecords.forEach((record, index) => {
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
 * Compares ranked mapping outputs using RBO and returns a Jest matcher result.
 * Input ordering does not matter, but output ranking does.
 *
 * Both arguments must be arrays of objects containing an input term and
 * a ranked array of output terms.
 * @param {{input: string, output: string[]}[]} received
 * Actual mapping outputs.
 * @param {{input: string, output: string[]}[]} expected
 * Expected mapping outputs.
 * @param {number} [threshold]
 * Minimum RBO score required for each comparison (0–1).
 * @param {number} [p]
 * RBO weighting parameter (0–1).
 * @returns {{pass: boolean, message: () => string}}
 * Jest matcher result.
 */
const toMatchRBOSnapshot = (received, expected, threshold = 0.7, p = 0.98) => {
  try {
    validateInputs(received, expected);

    const rboScoreRecords = computeRBOScores(received, expected, p);

    const failingRecords = rboScoreRecords.filter(
      ({ score }) => score < threshold
    );

    if (failingRecords.length === 0) {
      return {
        pass: true,
        // eslint-disable-next-line
        message: () => '',
      };
    }

    return {
      pass: false,
      // eslint-disable-next-line
      message: () =>
        [
          `RBO snapshot mismatch (${failingRecords.length} failing comparison${
            failingRecords.length > 1 ? 's' : ''
          }):`,
          '',
          ...formatRBODiffs(failingRecords),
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

export { computeRBOScores, formatRBODiffs, validateInputs };

export default toMatchRBOSnapshot;
