import fc from 'fast-check';
import MappingTermsSchema from '../../src/schemas/mappingTermsSchema.zod';

const arbMappingTermsFixture = fc.record({
  slot: fc.string(),
  path: fc.webPath(),
  terms: fc.record({
    canonical: fc.array(fc.string()),
    variantSpellingsCaseSpacing: fc.array(fc.string()),
    synonymsAbbreviations: fc.array(fc.string()),
    humanErrorsTyposPhonetics: fc.array(fc.string()),
    semanticallyRelated: fc.array(fc.string()),
    nullLikeValues: fc.array(fc.string()),
    invalidUnrelatedJunk: fc.array(fc.string()),
  }),
});

export default arbMappingTermsFixture;

test('Valid MappingTermsFixture shape', () => {
  fc.assert(
    fc.property(arbMappingTermsFixture, (fixture) => {
      expect(() => MappingTermsSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
