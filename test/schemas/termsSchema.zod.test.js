import fc from 'fast-check';
import TermsFixtureSchema from '../../src/schemas/termsFixtureSchema.zod';

const arbTermsFixture = fc
  .record({
    canonicalTerms: fc.array(fc.string()),
  })
  .chain(({ canonicalTerms }) =>
    fc.record({
      slots: fc.string(),
      enumsLen: fc.nat({ max: canonicalTerms.length }),
      terms: fc.record({
        canonical: fc.constant(canonicalTerms),
        'variant spellings, case, spacing': fc.array(fc.string()),
        'synonyms and abbreviations': fc.array(fc.string()),
        'human errors, typos, and phonetics': fc.array(fc.string()),
        'semantically related': fc.array(fc.string()),
        'null-like values': fc.array(fc.string()),
        'invalid, unrelated, and junk': fc.array(fc.string()),
      }),
    })
  );

test('Valid TermsFixture data', () => {
  fc.assert(
    fc.property(arbTermsFixture, (fixture) => {
      expect(() => TermsFixtureSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
