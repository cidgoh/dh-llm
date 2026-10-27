import { describe, jest } from '@jest/globals';
import fc from 'fast-check';
import { arbString } from '../../fixtures/sharedFixtures.js';
import parseMappingEvaluationResultJSON from '../parsers/mappingEvaluationResultParser.js';

jest.unstable_mockModule('rbo', () => ({
  default: jest.fn(),
}));

const {
  computeRBOScores,
  formatRBODiffs,
  validateInputs,
  default: toMatchRBOSnapshot,
} = await import('./rboSnapshot.js');

const { default: RBO } = await import('rbo');

jest.unstable_unmockModule('rbo');
const { default: OriginalRBO } = await import('rbo');

const arbComparableOutputs = fc.uniqueArray(arbString).chain((inputs) =>
  fc
    .array(fc.uniqueArray(arbString, { minLength: 1 }), {
      minLength: inputs.length,
      maxLength: inputs.length,
    })
    .map((outputs) =>
      inputs.map((input, index) => ({
        input,
        output: outputs[index],
      }))
    )
);

describe('validateInputs', () => {
  test('accepts identical inputs', () => {
    const received = [{ input: 'a', output: ['x'] }];
    const expected = [{ input: 'a', output: ['y'] }];
    expect(() => validateInputs(received, expected)).not.toThrow();
  });

  test('accepts different input order', () => {
    const received = [
      { input: 'a', output: ['x'] },
      { input: 'b', output: ['y'] },
    ];
    const expected = [
      { input: 'b', output: ['y'] },
      { input: 'a', output: ['x'] },
    ];
    expect(() => validateInputs(received, expected)).not.toThrow();
  });

  test('throws when input counts differ', () => {
    const received = [{ input: 'a', output: ['x'] }];
    const expected = [];
    expect(() => validateInputs(received, expected)).toThrow(
      'Input count mismatch'
    );
  });

  test('throws when input terms differ', () => {
    const received = [{ input: 'a', output: ['x'] }];
    const expected = [{ input: 'b', output: ['x'] }];
    expect(() => validateInputs(received, expected)).toThrow('Input mismatch');
  });

  test('ignores differences in output terms and rankings', () => {
    const received = [{ input: 'a', output: ['x', 'y'] }];
    const expected = [{ input: 'a', output: ['z', 'x'] }];
    expect(() => validateInputs(received, expected)).not.toThrow();
  });

  test('accepts empty results', () => {
    expect(() => validateInputs([], [])).not.toThrow();
  });
});

describe('computeRBOScores', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('returns empty array for empty inputs', () => {
    expect(computeRBOScores([], [])).toEqual([]);
    expect(RBO).not.toHaveBeenCalled();
  });

  test('computes RBO scores for corresponding inputs', () => {
    const mockCalculate = jest
      .fn()
      .mockReturnValueOnce(0.8)
      .mockReturnValueOnce(0.6);
    RBO.mockImplementation(() => ({
      calculate: mockCalculate,
    }));
    const received = [
      { input: 'a', output: ['x', 'y'] },
      { input: 'b', output: ['z'] },
    ];
    const expected = [
      { input: 'b', output: ['q'] },
      { input: 'a', output: ['y', 'x'] },
    ];
    expect(computeRBOScores(received, expected)).toEqual([
      {
        input: 'a',
        score: 0.8,
        received: ['x', 'y'],
        expected: ['y', 'x'],
      },
      {
        input: 'b',
        score: 0.6,
        received: ['z'],
        expected: ['q'],
      },
    ]);
    expect(RBO).toHaveBeenCalledTimes(2);
    expect(mockCalculate).toHaveBeenNthCalledWith(1, ['x', 'y'], ['y', 'x']);
    expect(mockCalculate).toHaveBeenNthCalledWith(2, ['z'], ['q']);
  });

  test('uses provided p value', () => {
    RBO.mockImplementation(() => ({
      calculate: jest.fn().mockReturnValue(0.5),
    }));
    const result = [{ input: 'a', output: ['x'] }];
    computeRBOScores(result, result, 0.5);
    expect(RBO).toHaveBeenCalledWith(0.5);
  });
});

describe('formatRBODiffs', () => {
  test('returns empty array for empty records', () => {
    expect(formatRBODiffs([])).toEqual([]);
  });

  test('formats a single record', () => {
    const records = [
      {
        input: 'Canada',
        score: 0.5,
        received: ['Canada', 'CAN'],
        expected: ['Canada'],
      },
    ];
    expect(formatRBODiffs(records)).toEqual([
      'Input: Canada',
      'Score: 0.50',
      'received: [Canada, CAN]',
      'expected: [Canada]',
    ]);
  });

  test('separates multiple records', () => {
    const records = [
      {
        input: 'Canada',
        score: 0.5,
        received: ['CAN'],
        expected: ['Canada'],
      },
      {
        input: 'USA',
        score: 0.3,
        received: ['US'],
        expected: ['United States'],
      },
    ];

    expect(formatRBODiffs(records)).toEqual([
      'Input: Canada',
      'Score: 0.50',
      'received: [CAN]',
      'expected: [Canada]',
      '---',
      'Input: USA',
      'Score: 0.30',
      'received: [US]',
      'expected: [United States]',
    ]);
  });

  test('formats scores to two decimal places', () => {
    const records = [
      {
        input: 'a',
        score: 0.3333333,
        received: ['x'],
        expected: ['y'],
      },
    ];
    expect(formatRBODiffs(records)).toContain('Score: 0.33');
  });

  test('handles empty output arrays', () => {
    const records = [
      {
        input: 'a',
        score: 0,
        received: [],
        expected: [],
      },
    ];
    expect(formatRBODiffs(records)).toEqual([
      'Input: a',
      'Score: 0.00',
      'received: []',
      'expected: []',
    ]);
  });
});

describe('toMatchRBOSnapshot', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('passes when all scores meet threshold', () => {
    RBO.mockImplementation(() => ({
      calculate: jest.fn().mockReturnValue(0.8),
    }));
    const received = [{ input: 'a', output: ['x'] }];
    const expected = [{ input: 'a', output: ['y'] }];
    const result = toMatchRBOSnapshot(received, expected);
    expect(result.pass).toBe(true);
    expect(result.message()).toBe('');
  });

  test('fails when any score is below threshold', () => {
    RBO.mockImplementation(() => ({
      calculate: jest.fn().mockReturnValue(0.5),
    }));
    const received = [{ input: 'a', output: ['x'] }];
    const expected = [{ input: 'a', output: ['y'] }];
    const result = toMatchRBOSnapshot(received, expected);
    expect(result.pass).toBe(false);
    expect(result.message()).toContain('Score: 0.50');
    expect(result.message()).toContain('Input: a');
  });

  test('uses provided p value', () => {
    RBO.mockImplementation(() => ({
      calculate: jest.fn().mockReturnValue(1),
    }));
    const result = [{ input: 'a', output: ['x'] }];
    toMatchRBOSnapshot(result, result, 0.8, 0.5);
    expect(RBO).toHaveBeenCalledWith(0.5);
  });

  test('fails on mismatched inputs before computing RBO', () => {
    const received = [{ input: 'a', output: ['x'] }];
    const expected = [{ input: 'b', output: ['x'] }];
    const result = toMatchRBOSnapshot(received, expected);
    expect(result.pass).toBe(false);
    expect(result.message()).toContain('Input mismatch');
    expect(RBO).not.toHaveBeenCalled();
  });
});

describe('toMatchRBOSnapshot (property-based)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    RBO.mockImplementation((p) => new OriginalRBO(p));
  });

  test('passes when received and expected are identical', () => {
    fc.assert(
      fc.property(arbComparableOutputs, (output) => {
        const result = toMatchRBOSnapshot(output, output);
        return result.pass === true;
      }),
      { numRuns: 10 }
    );
  });

  test('input order does not affect comparison', () => {
    fc.assert(
      fc.property(arbComparableOutputs, (output) => {
        const reversed = [...output].reverse();
        const result = toMatchRBOSnapshot(output, reversed);
        return result.pass === true;
      }),
      { numRuns: 10 }
    );
  });

  test('fails for disjoint output rankings', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(arbString, { minLength: 2, maxLength: 2 }),
        ([a, b]) => {
          const received = [{ input: 'term', output: [a] }];
          const expected = [{ input: 'term', output: [b] }];
          const result = toMatchRBOSnapshot(received, expected);
          return result.pass === false;
        }
      ),
      { numRuns: 10 }
    );
  });
});

describe('toMatchRBOSnapshot (golden fixtures)', () => {
  // eslint-disable-next-line jsdoc/require-jsdoc
  const toComparable = (result) =>
    result.flatMap(({ results }) =>
      results.map(({ input, output }) => ({ input, output }))
    );

  const rboGoldenFixture = toComparable(
    parseMappingEvaluationResultJSON(
      'test/helpers/snapshot_helpers/rboSnapshot.golden.fixture.json'
    )
  );

  const rboAlteredFixture = toComparable(
    parseMappingEvaluationResultJSON(
      'test/helpers/snapshot_helpers/rboSnapshot.altered.fixture.json'
    )
  );

  beforeEach(() => {
    jest.clearAllMocks();
    RBO.mockImplementation((p) => new OriginalRBO(p));
  });

  test('passes when received matches golden fixture', () => {
    const result = toMatchRBOSnapshot(rboGoldenFixture, rboGoldenFixture);
    expect(result.pass).toBe(true);
  });

  test('fails when received differs from golden', () => {
    const result = toMatchRBOSnapshot(
      rboAlteredFixture,
      rboGoldenFixture,
      0.95,
      0.9
    );
    expect(result.pass).toBe(false);
    expect(result.message()).toMatchSnapshot();
  });
});
