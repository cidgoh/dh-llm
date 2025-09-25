import fc from 'fast-check';
import { jest } from '@jest/globals';
import arbDHSchemaFixture from '../schemas/dhSchemaSchema.zod.test';
import arbMappingTermsFixture from '../schemas/mappingTermsSchema.zod.test';
import MappingTermsResolver from '../../src/resolvers/mappingTermsResolver';
import MappingTermsSchema from '../../src/schemas/mappingTermsSchema.zod';
import MappingResultsSchema from '../../src/schemas/mappingResultsSchema.zod';
import parseDHSchemaYaml from '../../src/parsers/dhSchemaYamlParser';
import parseMappingTermsYaml from '../../src/parsers/mappingTermsYamlParser';

const actualDHSchemaFixture = parseDHSchemaYaml(
  'test/fixtures/dh-schemas/canada-covid19.yaml'
);

const actualMappingTermsFixture = parseMappingTermsYaml(
  'test/fixtures/mapping-terms/canada-covid19/organism.yaml'
);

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

  test('Constructor sets permissibleVals correctly', () => {
    const someDHSchema = {
      slots: {
        slot1: { any_of: [{ range: 'Enum1' }] },
        slot2: { any_of: [{ range: 'Enum2' }] },
      },
      enums: {
        Enum1: { permissible_values: { X: {}, Y: {} } },
        Enum2: { permissible_values: { A: {}, B: {} } },
      },
    };
    const someMappingTermsFixture = {
      ...actualMappingTermsFixture,
      slot: 'slot1',
    };
    const instance = new MappingTermsResolver(
      someMappingTermsFixture,
      someDHSchema
    );
    expect(instance.permissibleVals).toEqual({
      slot1: ['X', 'Y'],
      slot2: ['A', 'B'],
    });
  });

  test('No thrown error if mappingTerms slot in permissibleVals', () => {
    fc.assert(
      fc.property(
        arbLinkedFixtures,
        ([mappingTermsFixture, dhSchemaFixture]) => {
          const instance = new MappingTermsResolver(
            mappingTermsFixture,
            dhSchemaFixture
          );
          expect(instance.permissibleVals).toHaveProperty([
            instance.mappingTerms.slot,
          ]);
        }
      ),
      { verbose: 1 }
    );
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

test('getSlotPermissibleValues retrieves correct permissible values', () => {
  const someDHSchema = {
    slots: {
      foo: { any_of: [{ range: 'bar' }] },
    },
    enums: {
      bar: { permissible_values: { ham: {}, spam: {}, eggs: {} } },
    },
  };
  const someMappingTermsFixture = {
    ...actualMappingTermsFixture,
    slot: 'foo',
  };
  const instance = new MappingTermsResolver(
    someMappingTermsFixture,
    someDHSchema
  );
  expect(instance.getSlotPermissibleValues()).toEqual(['ham', 'spam', 'eggs']);
});

test('mappingTermsBatchWrapper wraps single term function correctly', () => {
  const singleFn = jest.fn((term, vocab) => `${term}_${vocab.length}`);
  const wrappedFn = MappingTermsResolver.mappingTermsBatchWrapper(singleFn);
  fc.assert(
    fc.property(arbMappingTermsFixture, (mappingTerms) => {
      const result = wrappedFn(mappingTerms, ['ham', 'spam', 'eggs']);
      // 0. MappingResultsSchema
      expect(() => MappingResultsSchema.parse(result)).not.toThrow();
      // 1. categories match
      expect(result.map((r) => r.category)).toEqual(
        Object.keys(mappingTerms.terms)
      );
      // 2. results length match
      result.forEach(({ category, results }) => {
        expect(results.length).toBe(mappingTerms.terms[category].length);
        // 3. each result matches singleFn(term, vocab)
        results.forEach((outputTerm, i) => {
          const inputTerm = mappingTerms.terms[category][i];
          // vocab.length is 3
          expect(outputTerm).toEqual({
            input: inputTerm,
            output: `${inputTerm}_3`,
          });
        });
      });
    })
  );
});

test('mapTerms calls mapperFn with correct arguments', () => {
  const mapperFn = jest.fn((arr1, arr2) => arr1.map((e, i) => e + arr2[i]));
  const inputData = ['foo', 'bar', 'foobar'];
  const targetVocabulary = ['ham', 'spam', 'eggs'];

  const result = MappingTermsResolver.mapTerms(
    inputData,
    targetVocabulary,
    mapperFn
  );

  expect(mapperFn).toHaveBeenCalledTimes(1);
  expect(mapperFn).toHaveBeenCalledWith(inputData, targetVocabulary);
  expect(result).toEqual(['fooham', 'barspam', 'foobareggs']);
});
