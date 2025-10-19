import fc from 'fast-check';
// eslint-disable-next-line max-len
import MappingTermsResultsSchema from '../../src/schemas/mappingTermsResultsSchema.zod';

const arbMappingResults = fc.array(
  fc.record({
    category: fc.string(),
    results: fc.array(
      fc.record({
        input: fc.string(),
        output: fc.array(fc.string(), { minLength: 1 }),
        transformed: fc.boolean(),
        error: fc.option(fc.string()),
      })
    ),
  })
);

test('Valid MappingTermsResults shape', () => {
  fc.assert(
    fc.property(arbMappingResults, (fixture) => {
      expect(() => MappingTermsResultsSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
