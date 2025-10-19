import fc from 'fast-check';
import { arbMappingTermsFixture } from '../fixtures/sharedFixtures';
import MappingTermsSchema from '../../src/schemas/mappingTermsSchema.zod';

test('Valid MappingTermsFixture shape', () => {
  fc.assert(
    fc.property(arbMappingTermsFixture, (fixture) => {
      expect(() => MappingTermsSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
