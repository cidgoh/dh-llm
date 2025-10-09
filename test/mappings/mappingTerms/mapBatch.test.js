import { jest } from '@jest/globals';
import fc from 'fast-check';
import {
  arbMappingTermsFixture,
  simpleMappingTerms,
} from '../../fixtures/sharedFixtures';
import mapBatch from '../../../src/mappings/mappingTerms/mapBatch';
// eslint-disable-next-line max-len
import MappingTermsResultsSchema from '../../../src/schemas/mappingTermsResultsSchema.zod';

describe('mapBatch', () => {
  test('Wraps single term function correctly', () => {
    const singleFn = jest.fn((term) => [`${term}_mapped`]);
    fc.assert(
      fc.property(arbMappingTermsFixture, (mappingTerms) => {
        const result = mapBatch(singleFn, mappingTerms);
        // 0. MappingTermsResultsSchema
        expect(() => MappingTermsResultsSchema.parse(result)).not.toThrow();
        // 1. categories match
        expect(result.map((r) => r.category)).toEqual(
          Object.keys(mappingTerms.terms)
        );
        // 2. results length match
        result.forEach(({ category, results }) => {
          expect(results.length).toBe(mappingTerms.terms[category].length);
          // 3. each result matches singleFn(term)
          results.forEach((outputTerm, i) => {
            const inputTerm = mappingTerms.terms[category][i];
            expect(outputTerm).toEqual({
              input: inputTerm,
              output: [`${inputTerm}_mapped`],
              transformed: true,
            });
          });
        });
      })
    );
  });

  test('Defaults output to input when mapper returns undefined or null', () => {
    const someMappingTerms = {
      ...simpleMappingTerms,
    };
    someMappingTerms.terms.canonical = ['foo', 'bar', 'baz'];
    const singleFn = jest.fn((term) => {
      if (term === 'bar') return undefined;
      if (term === 'baz') return null;
      return [`${term}_mapped`];
    });
    const result = mapBatch(singleFn, simpleMappingTerms);
    const { results } = result.find((r) => r.category === 'canonical');
    const [foo, bar, baz] = results;
    expect(foo).toEqual({
      input: 'foo',
      output: ['foo_mapped'],
      transformed: true,
    });
    expect(bar).toEqual({
      input: 'bar',
      output: ['bar'],
      transformed: false,
    });
    expect(baz).toEqual({
      input: 'baz',
      output: ['baz'],
      transformed: false,
    });
  });

  test('Handles non-array return from singleFn gracefully', () => {
    const someMappingTerms = { ...simpleMappingTerms };
    someMappingTerms.terms.canonical = ['oops', 'ok'];
    const singleFn = jest.fn((term) =>
      term === 'oops' ? 'not-an-array' : [`${term}_mapped`]
    );

    const result = mapBatch(singleFn, someMappingTerms);
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results).toEqual([
      { input: 'oops', output: ['oops'], transformed: false },
      { input: 'ok', output: ['ok_mapped'], transformed: true },
    ]);
  });

  test('Filters out non-string elements returned from singleFn', () => {
    const someMappingTerms = { ...simpleMappingTerms };
    someMappingTerms.terms.canonical = ['weird', 'fine'];
    const singleFn = jest.fn((term) =>
      term === 'weird' ? [42, 'ok', null] : [`${term}_mapped`]
    );

    const result = mapBatch(singleFn, someMappingTerms);
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results).toEqual([
      { input: 'weird', output: ['ok'], transformed: true },
      { input: 'fine', output: ['fine_mapped'], transformed: true },
    ]);
  });

  test('Sets transformed flag correctly', () => {
    const someMappingTerms = { ...simpleMappingTerms };
    someMappingTerms.terms.canonical = ['red', 'blue'];
    const singleFn = jest.fn((term) => (term === 'red' ? ['rouge'] : [term]));
    const result = mapBatch(singleFn, someMappingTerms);
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results).toEqual([
      { input: 'red', output: ['rouge'], transformed: true },
      { input: 'blue', output: ['blue'], transformed: false },
    ]);
  });

  test('Catches errors and records them', () => {
    const someMappingTerms = { ...simpleMappingTerms };
    someMappingTerms.terms.canonical = ['cat', 'dog', 'fish'];
    const singleFn = jest.fn((term) => {
      if (term === 'dog') throw new Error('No mapping found');
      return [`${term}_mapped`];
    });
    const result = mapBatch(singleFn, someMappingTerms);
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results).toEqual([
      { input: 'cat', output: ['cat_mapped'], transformed: true },
      {
        input: 'dog',
        output: ['dog'],
        transformed: false,
        error: 'No mapping found',
      },
      { input: 'fish', output: ['fish_mapped'], transformed: true },
    ]);
  });
});
