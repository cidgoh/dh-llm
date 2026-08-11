import fc from 'fast-check';
import { arbMappingTermsResultsFixture } from '../fixtures/sharedFixtures.js';
import MappingTermsResultsSchema from '../../src/schemas/mappingTermsResultsSchema.zod.js';

test('Valid MappingTermsResults shape', () => {
  fc.assert(
    fc.property(arbMappingTermsResultsFixture, (fixture) => {
      expect(() => MappingTermsResultsSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
