import { actualMappingTermsResultsFixture } from '../fixtures/sharedFixtures';
import toMatchRBOSnapshot, { extractComparableOutputs } from './rboSnapshot';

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

test('Stub rbo snapshot fn', () => {
  const result = toMatchRBOSnapshot(
    actualMappingTermsResultsFixture,
    actualMappingTermsResultsFixture
  );
  expect(result.pass).toBe(false);
  expect(result.message).toEqual(expect.any(Function));
  expect(result.message()).toBe('');
});
