import normalizedExactMap from '../../../src/mappings/singleInputTerm/normalizedExactMapping.js';

test('Failed normalized exact mapping', () => {
  expect(normalizedExactMap(' foo ', ['foop', 'bar', 'ham'])).toBe(' foo ');
});

test('Successful normalized exact mapping', () => {
  expect(normalizedExactMap('foo', [' FOO', 'bar', 'ham'])).toBe(' FOO');
});
