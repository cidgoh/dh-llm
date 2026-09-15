import batchItems from '../../src/utils/batchItems.js';

describe('batchItems', () => {
  test('splits items into evenly sized batches', () => {
    const items = ['a', 'b', 'c', 'd'];
    const result = batchItems(items, 2);
    expect(result).toStrictEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  test('allows the final batch to contain fewer items', () => {
    const items = ['a', 'b', 'c', 'd', 'e'];
    const result = batchItems(items, 2);
    expect(result).toStrictEqual([['a', 'b'], ['c', 'd'], ['e']]);
  });

  test('returns one batch when batchSize exceeds the number of items', () => {
    const items = ['a', 'b'];
    const result = batchItems(items, 5);
    expect(result).toStrictEqual([['a', 'b']]);
  });

  test('creates one batch per term when batchSize is 1', () => {
    const items = ['a', 'b', 'c'];
    const result = batchItems(items, 1);
    expect(result).toStrictEqual([['a'], ['b'], ['c']]);
  });

  test('returns an empty array for empty items', () => {
    const result = batchItems([], 3);
    expect(result).toStrictEqual([]);
  });

  test.each([0, -1, 1.5])(
    'throws when batchSize is not a positive integer: %p',
    (batchSize) => {
      expect(() => batchItems(['a', 'b'], batchSize)).toThrow(TypeError);
    }
  );

  test('batches non-string items', () => {
    const items = [
      { term: 'a', candidate: 'A' },
      { term: 'b', candidate: 'B' },
      { term: 'c', candidate: 'C' },
    ];
    expect(batchItems(items, 2)).toStrictEqual([
      [
        { term: 'a', candidate: 'A' },
        { term: 'b', candidate: 'B' },
      ],
      [{ term: 'c', candidate: 'C' }],
    ]);
  });
});
