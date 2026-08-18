import fc from 'fast-check';
import { arbMappingResultFixture } from '../fixtures/sharedFixtures.js';
import MappingResultSchema from '../../src/schemas/mappingResultSchema.zod.js';

test('Valid MappingResultFixture shape', () => {
  fc.assert(
    fc.property(arbMappingResultFixture, (fixture) => {
      expect(() => MappingResultSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
