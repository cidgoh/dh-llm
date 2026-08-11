import fuzzyMap from '../../../src/mappings/singleInputTerm/fuzzyMapping.js';

const vocabulary = ['Heart Attack', 'Stroke', 'Myocardial Infarction'];

describe('fuzzyMap', () => {
  test('Exact match returns vocabulary entry', () => {
    expect(fuzzyMap('Heart Attack', vocabulary)).toEqual(['Heart Attack']);
  });

  test('Case and whitespace differences are normalized', () => {
    expect(fuzzyMap(' heart attack ', vocabulary)).toEqual(['Heart Attack']);
  });

  test('Partial/fuzzy match returns closest entry', () => {
    expect(fuzzyMap('Heaart Atack', vocabulary)).toEqual(['Heart Attack']);
  });

  test('No reasonable match returns input unchanged', () => {
    expect(fuzzyMap('Cancer', vocabulary)).toEqual(['Cancer']);
  });

  test('Returns multiple top matches when topN > 1', () => {
    const result = fuzzyMap('ar', vocabulary, 2);
    expect(result).toEqual(['Heart Attack', 'Myocardial Infarction']);
    expect(result.length).toBeLessThanOrEqual(2);
  });

  test('Returns fewer matches if less than topN available', () => {
    const result = fuzzyMap('Stroke', vocabulary, 5);
    expect(result).toEqual(['Stroke']);
  });

  test('Empty vocabulary returns input term', () => {
    const result = fuzzyMap('Heart Attack', []);
    expect(result).toEqual(['Heart Attack']);
  });
});
