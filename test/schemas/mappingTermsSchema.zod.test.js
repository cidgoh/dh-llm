import fc from 'fast-check';
import { arbMappingTermsFixture } from '../fixtures/sharedFixtures.js';
import MappingTermsSchema from '../../src/schemas/mappingTermsSchema.zod.js';

test('Valid MappingTermsFixture shape', () => {
  fc.assert(
    fc.property(arbMappingTermsFixture, (fixture) => {
      expect(() => MappingTermsSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
