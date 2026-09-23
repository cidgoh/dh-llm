import fc from 'fast-check';
import { arbMappingEvaluationFixture } from '../fixtures/sharedFixtures.js';
import mappingEvaluationResultFromMappingResult from '../../src/adapters/mappingEvaluationResultFromMappingResult.js';

describe('mappingEvaluationResultFromMappingResult', () => {
  test('Converts MappingResult + preserve MappingEvaluation structure', () => {
    fc.assert(
      fc.property(arbMappingEvaluationFixture, (mappingEvaluation) => {
        const inputTerms = Object.values(mappingEvaluation.terms).flat();
        const mappingResult = Object.fromEntries(
          inputTerms.map((term) => [term, [`${term}_mapped`]])
        );
        const result = mappingEvaluationResultFromMappingResult(
          mappingEvaluation,
          mappingResult
        );
        expect(result.map(({ category }) => category)).toEqual(
          Object.keys(mappingEvaluation.terms).sort()
        );
        result.forEach(({ category, results }) => {
          expect(results).toHaveLength(
            mappingEvaluation.terms[category].length
          );
          results.forEach((mapping, i) => {
            const input = mappingEvaluation.terms[category][i];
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
    const mappingEvaluation = {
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
    const result = mappingEvaluationResultFromMappingResult(
      mappingEvaluation,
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
    const mappingEvaluation = {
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
    const result = mappingEvaluationResultFromMappingResult(
      mappingEvaluation,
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
    const mappingEvaluation = {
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
    const result = mappingEvaluationResultFromMappingResult(
      mappingEvaluation,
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
