import fc from 'fast-check';
import MappingTermsFixtureSchema from '../../src/schemas/mappingTermsFixtureSchema.zod';
import preprocessStr from '../../src/utils/preprocessing';

const arbMappingTermsFixture = fc
  .record({
    canonicalTerms: fc.array(fc.string()),
  })
  .chain(({ canonicalTerms }) =>
    fc.record({
      slot: fc.string(),
      'enums-len': fc.integer({ min: canonicalTerms.length }),
      terms: fc.record({
        canonical: fc.constant(canonicalTerms),
        variantSpellingsCaseSpacing: fc.array(fc.string()),
        synonymsAbbreviations: fc.array(fc.string()),
        humanErrorsTyposPhonetics: fc.array(fc.string()),
        semanticallyRelated: fc.array(fc.string()),
        nullLikeValues: fc.array(fc.string()),
        invalidUnrelatedJunk: fc.array(fc.string()),
      }),
    })
  );

test('Valid MappingTermsFixture data structure', () => {
  fc.assert(
    fc.property(arbMappingTermsFixture, (fixture) => {
      expect(() => MappingTermsFixtureSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});

test('enums-len smaller than canonical', () => {
  fc.assert(
    fc.property(arbMappingTermsFixture, (fixture) => {
      // eslint-disable-next-line no-param-reassign
      fixture['enums-len'] = 1;
      // eslint-disable-next-line no-param-reassign
      fixture.terms.canonical = ['foo', 'bar'];

      expect(() => MappingTermsFixtureSchema.parse(fixture)).toThrow();
    }),
    { verbose: 1 }
  );
});

// Integration test
test('MappingTermsFixture data preprocessed', () => {
  fc.assert(
    fc.property(arbMappingTermsFixture, (fixture) => {
      const parsedMappingTermsFixture =
        MappingTermsFixtureSchema.parse(fixture);
      Object.values(parsedMappingTermsFixture.terms).forEach((arr) => {
        expect(arr.every((s) => s === preprocessStr(s))).toBe(true);
      });
    }),
    { verbose: 1 }
  );
});
