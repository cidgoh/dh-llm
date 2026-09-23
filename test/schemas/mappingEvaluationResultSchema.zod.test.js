import fc from 'fast-check';
import { arbMappingEvaluationResultFixture } from '../fixtures/sharedFixtures.js';
import MappingEvaluationResultSchema from '../../src/schemas/mappingEvaluationResultSchema.zod.js';

test('Valid MappingEvaluationResult shape', () => {
  fc.assert(
    fc.property(arbMappingEvaluationResultFixture, (fixture) => {
      expect(() => MappingEvaluationResultSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
