import fc from 'fast-check';
import MappingResultsSchema from '../../src/schemas/mappingResultsSchema.zod';

const arbMappingResults = fc.array(
  fc.record({
    category: fc.string(),
    results: fc.array(
      fc.record({
        input: fc.string(),
        output: fc.string(),
        success: fc.option(fc.boolean(), { nil: undefined }),
      })
    ),
  })
);

test('Valid MappingResults shape', () => {
  fc.assert(
    fc.property(arbMappingResults, (fixture) => {
      expect(() => MappingResultsSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
