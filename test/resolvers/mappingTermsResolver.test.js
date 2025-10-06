import fc from 'fast-check';
import { jest } from '@jest/globals';
import arbDHSchemaFixture from '../schemas/dhSchemaSchema.zod.test';
import arbMappingTermsFixture from '../schemas/mappingTermsSchema.zod.test';
import MappingTermsResolver from '../../src/resolvers/mappingTermsResolver';
import MappingTermsSchema from '../../src/schemas/mappingTermsSchema.zod';
// eslint-disable-next-line max-len
import MappingTermsResultsSchema from '../../src/schemas/mappingTermsResultsSchema.zod';
import parseDHSchemaYaml from '../../src/parsers/dhSchemaYamlParser';
import parseMappingTermsYaml from '../../src/parsers/mappingTermsYamlParser';

const actualDHSchemaFixture = parseDHSchemaYaml(
  'test/fixtures/dh-schemas/canada-covid19.yaml'
);

const actualMappingTermsFixture = parseMappingTermsYaml(
  'test/fixtures/mapping-terms/canada-covid19/organism.yaml'
);

const simpleDHSchema = {
  slots: {
    someSlot: { any_of: [{ range: 'someEnum' }] },
  },
  enums: {
    someEnum: { permissible_values: { foo: {}, bar: {} } },
  },
};

const simpleMappingTerms = {
  ...actualMappingTermsFixture,
  slot: 'someSlot',
};

// We need to generate arbitrary slot-linked MappingTerms and DHSchema fixtures
const arbLinkedFixtures = fc.string().chain((slotName) => {
  const dhSchemaWithSlot = arbDHSchemaFixture.map((dhSchema) => ({
    ...dhSchema,
    slots: {
      ...dhSchema.slots,
      [slotName]: {
        any_of: [{ range: `${slotName}Enum` }],
      },
    },
    enums: {
      ...dhSchema.enums,
      [`${slotName}Enum`]: {
        permissible_values: { foo: {}, bar: {} },
      },
    },
  }));

  const mappingTermsWithSlot = arbMappingTermsFixture.map((mappingTerms) => ({
    ...mappingTerms,
    slot: slotName,
  }));

  return fc.tuple(mappingTermsWithSlot, dhSchemaWithSlot);
});

describe('MappingTermsResolverConstructor', () => {
  // Ensure shape has not distorted after processing in constructor
  test('Arbitrary fixture instance mappingTerms has valid shape', () => {
    fc.assert(
      fc.property(
        arbLinkedFixtures,
        ([mappingTermsFixture, dhSchemaFixture]) => {
          const instance = new MappingTermsResolver(
            mappingTermsFixture,
            dhSchemaFixture
          );
          expect(() => {
            MappingTermsSchema.parse(instance.mappingTerms);
          }).not.toThrow();
        }
      ),
      { verbose: 1 }
    );
  });

  // Ensure shape has not distorted after processing in constructor
  test('Actual fixture instance mappingTerms has valid shape', () => {
    const instance = new MappingTermsResolver(
      actualMappingTermsFixture,
      actualDHSchemaFixture
    );
    expect(() => {
      MappingTermsSchema.parse(instance.mappingTerms);
    }).not.toThrow();
  });

  test('Constructor sets slotPermissibleVals correctly', () => {
    const instance = new MappingTermsResolver(
      simpleMappingTerms,
      simpleDHSchema
    );
    expect(instance.slotPermissibleVals).toEqual(['foo', 'bar']);
  });

  test('Constructor throws if mappingTerms slot not in permissibleVals', () => {
    fc.assert(
      fc.property(
        arbLinkedFixtures,
        ([mappingTermsFixture, dhSchemaFixture]) => {
          const someMappingTermsFixture = {
            ...mappingTermsFixture,
            slot: `${mappingTermsFixture.slot}_missing`,
          };
          expect(
            () =>
              new MappingTermsResolver(someMappingTermsFixture, dhSchemaFixture)
          ).toThrow(
            `Slot "${someMappingTermsFixture.slot}" does not have an any_of ` +
              'pointing to enums in schema'
          );
        }
      ),
      { verbose: 1 }
    );
  });
});

describe('mapBatch', () => {
  test('Wraps single term function correctly', () => {
    // eslint-disable-next-line no-unused-vars
    const singleFn = jest.fn((term, _) => `${term}_mapped`);
    fc.assert(
      fc.property(
        arbLinkedFixtures,
        ([mappingTermsFixture, dhSchemaFixture]) => {
          const instance = new MappingTermsResolver(
            mappingTermsFixture,
            dhSchemaFixture
          );
          const result = instance.mapBatch(singleFn);
          // 0. MappingTermsResultsSchema
          expect(() => MappingTermsResultsSchema.parse(result)).not.toThrow();
          // 1. categories match
          expect(result.map((r) => r.category)).toEqual(
            Object.keys(instance.mappingTerms.terms)
          );
          // 2. results length match
          result.forEach(({ category, results }) => {
            expect(results.length).toBe(
              instance.mappingTerms.terms[category].length
            );
            // 3. each result matches singleFn(term, vocab)
            results.forEach((outputTerm, i) => {
              const inputTerm = instance.mappingTerms.terms[category][i];
              expect(outputTerm).toEqual({
                input: inputTerm,
                output: [`${inputTerm}_mapped`],
                transformed: true,
              });
            });
          });
        }
      )
    );
  });

  test('Defaults output to input when mapper returns undefined or null', () => {
    const someMappingTerms = {
      ...simpleMappingTerms,
    };
    someMappingTerms.terms.canonical = ['foo', 'bar', 'baz'];
    // eslint-disable-next-line no-unused-vars
    const singleFn = jest.fn((term, _) => {
      if (term === 'bar') return undefined;
      if (term === 'baz') return null;
      return `${term}_mapped`;
    });
    const instance = new MappingTermsResolver(someMappingTerms, simpleDHSchema);
    const result = instance.mapBatch(singleFn);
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

  test('Sets transformed flag correctly', () => {
    const someMappingTerms = { ...simpleMappingTerms };
    someMappingTerms.terms.canonical = ['red', 'blue'];
    // eslint-disable-next-line no-unused-vars
    const singleFn = jest.fn((term, _) => (term === 'red' ? 'rouge' : term));
    const instance = new MappingTermsResolver(someMappingTerms, simpleDHSchema);
    const result = instance.mapBatch(singleFn);
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results).toEqual([
      { input: 'red', output: ['rouge'], transformed: true },
      { input: 'blue', output: ['blue'], transformed: false },
    ]);
  });

  test('catches errors and records them', () => {
    const someMappingTerms = { ...simpleMappingTerms };
    someMappingTerms.terms.canonical = ['cat', 'dog', 'fish'];
    const singleFn = jest.fn((term) => {
      if (term === 'dog') throw new Error('No mapping found');
      return `${term}_mapped`;
    });
    const instance = new MappingTermsResolver(someMappingTerms, simpleDHSchema);
    const result = instance.mapBatch(singleFn);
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

  test('mapBatch forwards options to singleInputTermFn', () => {
    const options = { debug: true, prefix: 'X_' };
    const singleFn = jest.fn((term, permissibleVals, opts) => opts.prefix);
    const instance = new MappingTermsResolver(
      simpleMappingTerms,
      simpleDHSchema
    );
    const result = instance.mapBatch(singleFn, options);
    // singleFn should have been called for every input term
    Object.values(simpleMappingTerms.terms)
      .flat()
      .forEach((term, i) => {
        expect(singleFn.mock.calls[i][2]).toEqual(options);
      });
    // The result array should contain the same options object as output
    Object.values(result).forEach((categoryResult) => {
      categoryResult.results.forEach((r) => {
        expect(r.output).toEqual([options.prefix]);
      });
    });
  });

  test('mapBatch defaults options to empty object if not provided', () => {
    // eslint-disable-next-line no-unused-vars
    const singleFn = jest.fn((term, permissibleVals, opts) => 'foo');
    const instance = new MappingTermsResolver(
      simpleMappingTerms,
      simpleDHSchema
    );
    instance.mapBatch(singleFn);
    Object.values(simpleMappingTerms.terms)
      .flat()
      .forEach((_, i) => {
        expect(singleFn.mock.calls[i][2]).toEqual({});
      });
  });
});

test('mapTerms calls mapperFn with correct arguments', () => {
  // eslint-disable-next-line no-unused-vars
  const mapperFn = jest.fn((mappingTerms, dhSchema) => 'single return value');
  const instance = new MappingTermsResolver(simpleMappingTerms, simpleDHSchema);
  const result = instance.mapTerms(mapperFn);
  expect(mapperFn).toHaveBeenCalledTimes(1);
  expect(mapperFn).toHaveBeenCalledWith(simpleMappingTerms, ['foo', 'bar'], {});
  expect(result).toEqual('single return value');
});

test('mapTerms forwards non-empty options to mapperFn', () => {
  const options = { debug: true, prefix: 'X_' };
  const mapperFn = jest.fn((mappingTerms, slotPermissibleVals, opts) => opts);
  const instance = new MappingTermsResolver(simpleMappingTerms, simpleDHSchema);
  const result = instance.mapTerms(mapperFn, options);
  expect(mapperFn).toHaveBeenCalledTimes(1);
  expect(mapperFn).toHaveBeenCalledWith(
    simpleMappingTerms,
    ['foo', 'bar'],
    options
  );
  expect(result).toEqual(options);
});
