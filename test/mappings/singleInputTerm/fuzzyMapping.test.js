import fuzzyMap from '../../../src/mappings/singleInputTerm/fuzzyMapping';

const vocabulary = ['Heart Attack', 'Stroke', 'Myocardial Infarction'];

test('Exact match returns vocabulary entry', () => {
  expect(fuzzyMap('Heart Attack', vocabulary)).toBe('Heart Attack');
});

test('Case and whitespace differences are normalized', () => {
  expect(fuzzyMap(' heart attack ', vocabulary)).toBe('Heart Attack');
});

test('Partial/fuzzy match returns closest entry', () => {
  expect(fuzzyMap('Heaart Atack', vocabulary)).toBe('Heart Attack');
});

test('No reasonable match returns input unchanged', () => {
  expect(fuzzyMap('Cancer', vocabulary)).toBe('Cancer');
});
