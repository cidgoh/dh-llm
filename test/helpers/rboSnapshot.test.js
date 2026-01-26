import { jest } from '@jest/globals';
import { actualMappingTermsResultsFixture } from '../fixtures/sharedFixtures';

jest.unstable_mockModule('rbo', () => ({
  default: jest.fn(),
}));

const {
  computeRBOScores,
  extractComparableOutputs,
  formatRBODiffs,
  validateStructureAndOrder,
  default: toMatchRBOSnapshot,
} = await import('./rboSnapshot');

const { default: RBO } = await import('rbo');

describe('extractComparableOutputs', () => {
  test('returns empty array for empty input', () => {
    const result = extractComparableOutputs([]);
    expect(result).toEqual([]);
  });

  test('extracts category/input/output in order', () => {
    const input = [
      {
        category: 'cat1',
        results: [
          { input: 'a', output: ['x', 'y'], transformed: false },
          { input: 'b', output: ['z'], transformed: true },
        ],
      },
      {
        category: 'cat2',
        results: [{ input: 'c', output: ['q'], transformed: false }],
      },
    ];
    const result = extractComparableOutputs(input);
    expect(result).toEqual([
      { category: 'cat1', input: 'a', output: ['x', 'y'] },
      { category: 'cat1', input: 'b', output: ['z'] },
      { category: 'cat2', input: 'c', output: ['q'] },
    ]);
  });

  test('ignores transformed and error fields', () => {
    const input = [
      {
        category: 'cat1',
        results: [
          { input: 'a', output: ['x'], transformed: true, error: 'err' },
        ],
      },
    ];
    const result = extractComparableOutputs(input);
    expect(result).toEqual([{ category: 'cat1', input: 'a', output: ['x'] }]);
  });

  test('preserves original order', () => {
    const input = [
      {
        category: 'catA',
        results: [
          { input: 'first', output: ['1'] },
          { input: 'second', output: ['2'] },
        ],
      },
      {
        category: 'catB',
        results: [{ input: 'third', output: ['3'] }],
      },
    ];
    const result = extractComparableOutputs(input);
    expect(result[0].category).toBe('catA');
    expect(result[1].category).toBe('catA');
    expect(result[2].category).toBe('catB');
    expect(result[0].input).toBe('first');
    expect(result[1].input).toBe('second');
    expect(result[2].input).toBe('third');
  });

  test('works with single category and single result', () => {
    const input = [
      {
        category: 'cat1',
        results: [{ input: 'x', output: ['a'] }],
      },
    ];
    const result = extractComparableOutputs(input);
    expect(result).toEqual([{ category: 'cat1', input: 'x', output: ['a'] }]);
  });
});

describe('validateStructureAndOrder', () => {
  test('does not throw for identical structure/order', () => {
    const received = [
      {
        category: 'cat1',
        results: [{ input: 'a', output: ['x'] }],
      },
    ];
    const expected = [
      {
        category: 'cat1',
        results: [{ input: 'a', output: ['x'] }],
      },
    ];
    expect(() => validateStructureAndOrder(received, expected)).not.toThrow();
  });

  test('throws if category order differs', () => {
    const received = [
      { category: 'cat1', results: [{ input: 'a', output: ['x'] }] },
      { category: 'cat2', results: [{ input: 'b', output: ['y'] }] },
    ];
    const expected = [
      { category: 'cat2', results: [{ input: 'b', output: ['y'] }] },
      { category: 'cat1', results: [{ input: 'a', output: ['x'] }] },
    ];
    expect(() => validateStructureAndOrder(received, expected)).toThrow();
  });

  test('throws if category names differ', () => {
    const received = [
      { category: 'cat1', results: [{ input: 'a', output: ['x'] }] },
    ];
    const expected = [
      { category: 'catX', results: [{ input: 'a', output: ['x'] }] },
    ];

    expect(() => validateStructureAndOrder(received, expected)).toThrow();
  });

  test('throws if number of categories differ', () => {
    const received = [
      { category: 'cat1', results: [{ input: 'a', output: ['x'] }] },
      { category: 'cat2', results: [{ input: 'b', output: ['y'] }] },
    ];
    const expected = [
      { category: 'cat1', results: [{ input: 'a', output: ['x'] }] },
    ];
    expect(() => validateStructureAndOrder(received, expected)).toThrow();
  });

  test('throws if result length differs within a category', () => {
    const received = [
      {
        category: 'cat1',
        results: [
          { input: 'a', output: ['x'] },
          { input: 'b', output: ['y'] },
        ],
      },
    ];
    const expected = [
      {
        category: 'cat1',
        results: [{ input: 'a', output: ['x'] }],
      },
    ];
    expect(() => validateStructureAndOrder(received, expected)).toThrow();
  });

  test('throws if input order differs within a category', () => {
    const received = [
      {
        category: 'cat1',
        results: [
          { input: 'a', output: ['x'] },
          { input: 'b', output: ['y'] },
        ],
      },
    ];
    const expected = [
      {
        category: 'cat1',
        results: [
          { input: 'b', output: ['y'] },
          { input: 'a', output: ['x'] },
        ],
      },
    ];
    expect(() => validateStructureAndOrder(received, expected)).toThrow();
  });

  test('does not care about output contents', () => {
    const received = [
      {
        category: 'cat1',
        results: [{ input: 'a', output: ['x'] }],
      },
    ];
    const expected = [
      {
        category: 'cat1',
        results: [{ input: 'a', output: ['y'] }],
      },
    ];
    expect(() => validateStructureAndOrder(received, expected)).not.toThrow();
  });

  test('works with empty results arrays', () => {
    const received = [{ category: 'cat1', results: [] }];
    const expected = [{ category: 'cat1', results: [] }];
    expect(() => validateStructureAndOrder(received, expected)).not.toThrow();
  });
});

describe('computeRBOScores', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('returns empty array when inputs are empty', () => {
    const mockCalculate = jest.fn();
    RBO.mockImplementation(() => ({
      calculate: mockCalculate,
    }));
    const result = computeRBOScores([], []);
    expect(result).toEqual([]);
    expect(RBO).toHaveBeenCalledTimes(1);
    expect(mockCalculate).not.toHaveBeenCalled();
  });

  test('computes RBO score for each comparable output pair in order', () => {
    const mockCalculate = jest
      .fn()
      .mockReturnValueOnce(0.8)
      .mockReturnValueOnce(0.6);
    RBO.mockImplementation(() => ({
      calculate: mockCalculate,
    }));
    const received = [
      { category: 'cat1', input: 'a', output: ['x', 'y'] },
      { category: 'cat1', input: 'b', output: ['z'] },
    ];
    const expected = [
      { category: 'cat1', input: 'a', output: ['x', 'y'] },
      { category: 'cat1', input: 'b', output: ['z'] },
    ];
    const result = computeRBOScores(received, expected);
    expect(result).toEqual([
      {
        category: 'cat1',
        input: 'a',
        score: 0.8,
        received: ['x', 'y'],
        expected: ['x', 'y'],
      },
      {
        category: 'cat1',
        input: 'b',
        score: 0.6,
        received: ['z'],
        expected: ['z'],
      },
    ]);
    expect(RBO).toHaveBeenCalledTimes(1);
    expect(mockCalculate).toHaveBeenCalledTimes(2);
    expect(mockCalculate).toHaveBeenCalledWith(
      received[0].output,
      expected[0].output
    );
    expect(mockCalculate).toHaveBeenCalledWith(
      received[1].output,
      expected[1].output
    );
  });

  test('instantiates RBO with provided p value', () => {
    const mockCalculate = jest.fn().mockReturnValue(0.5);
    RBO.mockImplementation(() => ({
      calculate: mockCalculate,
    }));
    const received = [{ category: 'cat1', input: 'a', output: ['x'] }];
    const expected = [{ category: 'cat1', input: 'a', output: ['x'] }];
    const pValue = 0.5;
    computeRBOScores(received, expected, pValue);
    expect(RBO).toHaveBeenCalledTimes(1);
    expect(RBO).toHaveBeenCalledWith(pValue);
  });
});

describe('formatRBODiffs', () => {
  test('returns empty array when no records provided', () => {
    const result = formatRBODiffs([]);
    expect(result).toEqual([]);
  });

  test('formats a single record into multiple lines', () => {
    const records = [
      {
        category: 'canonical',
        input: 'Canada',
        score: 0.5,
        received: ['Canada', 'CAN'],
        expected: ['Canada'],
      },
    ];
    const result = formatRBODiffs(records);
    expect(result.length).toBeGreaterThan(1);
    expect(result.join('\n')).toContain('canonical');
    expect(result.join('\n')).toContain('Canada');
    expect(result.join('\n')).toContain('0.5');
  });

  test('formats multiple records separated clearly', () => {
    const records = [
      {
        category: 'canonical',
        input: 'Canada',
        score: 0.5,
        received: ['Canada', 'CAN'],
        expected: ['Canada'],
      },
      {
        category: 'synonymsAbbreviations',
        input: 'USA',
        score: 0.3,
        received: ['United States', 'US'],
        expected: ['United States of America'],
      },
    ];
    const result = formatRBODiffs(records);
    const output = result.join('\n');
    expect(output).toContain('canonical');
    expect(output).toContain('synonymsAbbreviations');
    // Ensure ordering is preserved
    expect(output.indexOf('canonical')).toBeLessThan(
      output.indexOf('synonymsAbbreviations')
    );
  });

  test('formats scores consistently', () => {
    const records = [
      {
        category: 'canonical',
        input: 'Canada',
        score: 0.3333333,
        received: ['Canada'],
        expected: ['Canada'],
      },
    ];
    const result = formatRBODiffs(records);
    const output = result.join('\n');
    expect(output).toContain('Score: 0.33');
  });

  test('shows received and expected lists in readable form', () => {
    const records = [
      {
        category: 'canonical',
        input: 'Canada',
        score: 0.5,
        received: ['Canada', 'CAN'],
        expected: ['Canada'],
      },
    ];
    const result = formatRBODiffs(records);
    const output = result.join('\n');
    expect(output).toContain('received: [Canada, CAN]');
    expect(output).toContain('expected: [Canada]');
  });

  test('does not crash on empty received or expected arrays', () => {
    const records = [
      {
        category: 'canonical',
        input: 'Canada',
        score: 0.0,
        received: [],
        expected: [],
      },
    ];
    const result = formatRBODiffs(records);
    expect(result).toEqual([
      expect.stringContaining('canonical'),
      expect.stringContaining('Canada'),
      expect.stringContaining('Score: 0.00'),
      expect.stringContaining('received: []'),
      expect.stringContaining('expected: []'),
    ]);
  });

  test('formats records consistently (snapshot)', () => {
    const records = [
      {
        category: 'canonical',
        input: 'Canada',
        score: 0.5,
        received: ['Canada', 'CAN'],
        expected: ['Canada'],
      },
      {
        category: 'synonymsAbbreviations',
        input: 'USA',
        score: 0.3,
        received: ['United States', 'US'],
        expected: ['United States of America'],
      },
    ];

    const result = formatRBODiffs(records);
    expect(result).toMatchInlineSnapshot(`
      [
        "Category: canonical",
        "Input: Canada",
        "Score: 0.50",
        "received: [Canada, CAN]",
        "expected: [Canada]",
        "---",
        "Category: synonymsAbbreviations",
        "Input: USA",
        "Score: 0.30",
        "received: [United States, US]",
        "expected: [United States of America]",
      ]
    `);
  });
});

test('Stub rbo snapshot fn', () => {
  const result = toMatchRBOSnapshot(
    actualMappingTermsResultsFixture,
    actualMappingTermsResultsFixture
  );
  expect(result.pass).toBe(false);
  expect(result.message).toEqual(expect.any(Function));
  expect(result.message()).toBe('');
});
