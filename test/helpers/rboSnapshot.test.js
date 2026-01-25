import { actualMappingTermsResultsFixture } from '../fixtures/sharedFixtures';
import toMatchRBOSnapshot, {
  extractComparableOutputs,
  validateStructureAndOrder,
} from './rboSnapshot';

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

test('Stub rbo snapshot fn', () => {
  const result = toMatchRBOSnapshot(
    actualMappingTermsResultsFixture,
    actualMappingTermsResultsFixture
  );
  expect(result.pass).toBe(false);
  expect(result.message).toEqual(expect.any(Function));
  expect(result.message()).toBe('');
});
