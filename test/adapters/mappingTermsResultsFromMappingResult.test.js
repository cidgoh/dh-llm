import fc from 'fast-check';
import { arbMappingTermsFixture } from '../fixtures/sharedFixtures.js';
import mappingTermsResultsFromMappingResult from '../../src/adapters/mappingTermsResultsFromMappingResult.js';

describe('mappingTermsResultsFromMappingResult', () => {
  test('Converts MappingResult while preserving MappingTerms structure', () => {
    fc.assert(
      fc.property(arbMappingTermsFixture, (mappingTerms) => {
        const inputTerms = Object.values(mappingTerms.terms).flat();
        const mappingResult = Object.fromEntries(
          inputTerms.map((term) => [term, [`${term}_mapped`]])
        );
        const result = mappingTermsResultsFromMappingResult(
          mappingTerms,
          mappingResult
        );
        expect(result.map(({ category }) => category)).toEqual(
          Object.keys(mappingTerms.terms).sort()
        );
        result.forEach(({ category, results }) => {
          expect(results).toHaveLength(mappingTerms.terms[category].length);
          results.forEach((mapping, i) => {
            const input = mappingTerms.terms[category][i];
            expect(mapping).toEqual({
              input,
              output: [`${input}_mapped`],
              transformed: true,
            });
          });
        });
      })
    );
  });

  test('Defaults output to input when no mapping is found', () => {
    const mappingTerms = {
      slot: 'someSlot',
      terms: {
        canonical: ['foo', 'bar', 'baz'],
        variantSpellingsCaseSpacing: [],
        synonymsAbbreviations: [],
        humanErrorsTyposPhonetics: [],
        semanticallyRelated: [],
      },
    };
    const mappingResult = {
      foo: ['foo_mapped'],
      bar: [],
      // baz deliberately missing
    };
    const result = mappingTermsResultsFromMappingResult(
      mappingTerms,
      mappingResult
    );
    const { results } = result.find(({ category }) => category === 'canonical');
    expect(results).toEqual([
      {
        input: 'foo',
        output: ['foo_mapped'],
        transformed: true,
      },
      {
        input: 'bar',
        output: ['bar'],
        transformed: false,
      },
      {
        input: 'baz',
        output: ['baz'],
        transformed: false,
      },
    ]);
  });

  test('Sets transformed flag based on first mapping result', () => {
    const mappingTerms = {
      slot: 'someSlot',
      terms: {
        canonical: ['red', 'blue'],
        variantSpellingsCaseSpacing: [],
        synonymsAbbreviations: [],
        humanErrorsTyposPhonetics: [],
        semanticallyRelated: [],
      },
    };
    const mappingResult = {
      red: ['rouge'],
      blue: ['blue'],
    };
    const result = mappingTermsResultsFromMappingResult(
      mappingTerms,
      mappingResult
    );
    const { results } = result.find(({ category }) => category === 'canonical');
    expect(results).toEqual([
      {
        input: 'red',
        output: ['rouge'],
        transformed: true,
      },
      {
        input: 'blue',
        output: ['blue'],
        transformed: false,
      },
    ]);
  });

  test('Preserves mapping candidate order', () => {
    const mappingTerms = {
      slot: 'someSlot',
      terms: {
        canonical: ['apple'],
        variantSpellingsCaseSpacing: [],
        synonymsAbbreviations: [],
        humanErrorsTyposPhonetics: [],
        semanticallyRelated: [],
      },
    };
    const mappingResult = {
      apple: ['Apple', 'Apple fruit', 'Malus domestica'],
    };
    const result = mappingTermsResultsFromMappingResult(
      mappingTerms,
      mappingResult
    );
    const { results } = result.find(({ category }) => category === 'canonical');
    expect(results[0].output).toEqual([
      'Apple',
      'Apple fruit',
      'Malus domestica',
    ]);
  });
});
