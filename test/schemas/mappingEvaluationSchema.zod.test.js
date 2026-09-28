import fc from 'fast-check';
import { arbMappingEvaluationFixture } from '../fixtures/sharedFixtures.js';
import MappingEvaluationSchema from '../../src/schemas/mappingEvaluationSchema.zod.js';

test('Valid MappingEvaluationFixture shape', () => {
  fc.assert(
    fc.property(arbMappingEvaluationFixture, (fixture) => {
      expect(() => MappingEvaluationSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
