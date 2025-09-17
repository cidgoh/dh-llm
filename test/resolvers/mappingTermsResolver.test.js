import fc from 'fast-check';
import { jest } from '@jest/globals';
import arbDHSchemaSchemaFixture from '../schemas/dhSchemaSchema.zod.test';
import arbMappingTermsFixture from '../schemas/mappingTermsSchema.zod.test';
import MappingTermsResolver from '../../src/resolvers/mappingTermsResolver';
import MappingTermsSchema from '../../src/schemas/mappingTermsSchema.zod';
import parseDHSchemaYaml from '../../src/parsers/dhSchemaYamlParser';
import parseMappingTermsSchemaYaml from '../../src/parsers/mappingTermsYamlParser';

const actualDHSchemaFixture = parseDHSchemaYaml(
  'test/fixtures/dh-schemas/canada-covid19.yaml'
);

const actualMappingTermsFixture = parseMappingTermsSchemaYaml(
  'test/fixtures/mapping-terms/canada-covid19/organism.yaml'
);

describe('MappingTermsResolverConstructor', () => {
  // Ensure shape has not distorted after processing in constructor
  test('Arbitrary fixture instance mappingTerms has valid shape', () => {
    fc.assert(
      fc.property(
        arbMappingTermsFixture,
        arbDHSchemaSchemaFixture,
        (mappingTermsFixture, dhSchemaFixture) => {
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

  test('Constructor sets permissibleVals correctly', async () => {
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
    const instance = new MappingTermsResolver(
      actualMappingTermsFixture,
      someDHSchema
    );
    expect(instance.permissibleVals).toEqual({
      slot1: ['X', 'Y'],
      slot2: ['A', 'B'],
    });
    jest.unstable_unmockModule('../../src/parsers/dhSchemaYamlParser');
  });
});
