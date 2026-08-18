import fc from 'fast-check';
import { arbMappingRequestFixture } from '../fixtures/sharedFixtures.js';
import MappingRequestSchema from '../../src/schemas/mappingRequestSchema.zod.js';

test('Valid MappingRequestFixture shape', () => {
  fc.assert(
    fc.property(arbMappingRequestFixture, (fixture) => {
      expect(() => MappingRequestSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
