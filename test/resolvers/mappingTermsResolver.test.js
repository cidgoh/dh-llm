import fc from 'fast-check';
import arbMappingTermsFixture from '../schemas/mappingTermsSchema.zod.test';
import MappingTermsResolver from '../../src/resolvers/mappingTermsResolver';
import MappingTermsSchema from '../../src/schemas/mappingTermsSchema.zod';
import parseMappingTermsSchemaYaml from '../../src/parsers/mappingTermsYamlParser';

const actualMappingTermsFixture = parseMappingTermsSchemaYaml(
  'test/fixtures/mapping-terms/canada-covid19/organism.yaml'
);

describe('MappingTermsResolverConstructor', () => {
  // Ensure shape has not distorted after processing in constructor
  test('Arbitrary fixture instance has valid shape', () => {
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
  test('Actual fixture instance has valid shape', () => {
    const instance = new MappingTermsResolver(actualMappingTermsFixture);
    expect(() => {
      MappingTermsSchema.parse(instance.mappingTerms);
    }).not.toThrow();
  });
});

// TODO we will need permissibleVals attribute with similar tests
