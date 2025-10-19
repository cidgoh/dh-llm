// eslint-disable-next-line max-len
import normalizedExactMap from '../../../src/mappings/singleInputTerm/normalizedExactMapping';

test('Failed normalized exact mapping', () => {
  expect(normalizedExactMap(' foo ', ['foop', 'bar', 'ham'])).toBe(' foo ');
});

test('Successful normalized exact mapping', () => {
  expect(normalizedExactMap('foo', [' FOO', 'bar', 'ham'])).toBe(' FOO');
});
