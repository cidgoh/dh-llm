import fc from 'fast-check';
import { jest } from '@jest/globals';
import arbMappingTermsFixture from '../schemas/mappingTermsSchema.zod.test';
import MappingTermsSchema from '../../src/schemas/mappingTermsSchema.zod';
import parseMappingTermsSchemaYaml from '../../src/parsers/mappingTermsYamlParser';

const actualMappingTermsFixture = parseMappingTermsSchemaYaml(
  'test/fixtures/mapping-terms/canada-covid19/organism.yaml'
);

afterEach(() => {
  jest.resetModules();
  jest.restoreAllMocks();
});

describe('MappingTermsResolverConstructor', () => {
  // Ensure shape has not distorted after processing in constructor
  test('Arbitrary fixture instance mappingTerms has valid shape', async () => {
    const { default: MappingTermsResolver } = await import(
      '../../src/resolvers/mappingTermsResolver'
    );
    fc.assert(
      fc.property(arbMappingTermsFixture, (fixture) => {
        const instance = new MappingTermsResolver(fixture);
        expect(() => {
          MappingTermsSchema.parse(instance.mappingTerms);
        }).not.toThrow();
      }),
      { verbose: 1 }
    );
  });

  // Ensure shape has not distorted after processing in constructor
  test('Actual fixture instance mappingTerms has valid shape', async () => {
    const { default: MappingTermsResolver } = await import(
      '../../src/resolvers/mappingTermsResolver'
    );
    const instance = new MappingTermsResolver(actualMappingTermsFixture);
    expect(() => {
      MappingTermsSchema.parse(instance.mappingTerms);
    }).not.toThrow();
  });

  test('Constructor sets permissibleVals correctly', async () => {
    jest.unstable_mockModule('../../src/parsers/dhSchemaYamlParser', () => ({
      default: () => ({
        slots: {
          slot1: { any_of: [{ range: 'Enum1' }] },
          slot2: { any_of: [{ range: 'Enum2' }] },
        },
        enums: {
          Enum1: { permissible_values: { X: {}, Y: {} } },
          Enum2: { permissible_values: { A: {}, B: {} } },
        },
      }),
    }));
    const { default: MappingTermsResolver } = await import(
      '../../src/resolvers/mappingTermsResolver'
    );
    const instance = new MappingTermsResolver(actualMappingTermsFixture);
    expect(instance.permissibleVals).toEqual({
      slot1: ['X', 'Y'],
      slot2: ['A', 'B'],
    });
    jest.unstable_unmockModule('../../src/parsers/dhSchemaYamlParser');
  });
});
