import fc from 'fast-check';
import {
  arbDHSchemaSchemaFixture,
  actualMappingTermsFixture,
  arbMappingTermsFixture,
  simpleMappingTerms,
} from '../fixtures/sharedFixtures';
import MappingTermsResolver from '../../src/resolvers/mappingTermsResolver';
import MappingTermsSchema from '../../src/schemas/mappingTermsSchema.zod';
// eslint-disable-next-line max-len
import parseDHSchemaYaml from '../../src/parsers/dhSchemaYamlParser';

const actualDHSchemaFixture = parseDHSchemaYaml(
  'test/fixtures/dh-schemas/canada-covid19.yaml'
);

const simpleDHSchema = {
  slots: {
    someSlot: { any_of: [{ range: 'someEnum' }] },
  },
  enums: {
    someEnum: { permissible_values: { foo: {}, bar: {} } },
  },
};

// We need to generate arbitrary slot-linked MappingTerms and DHSchema fixtures
const arbLinkedFixtures = fc.string().chain((slotName) => {
  const dhSchemaWithSlot = arbDHSchemaSchemaFixture.map((dhSchema) => ({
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
