import fc from 'fast-check';
import ClientModelsSchema from '../../src/schemas/clientModelsSchema.zod.js';

test('Valid ClientModelsSchema shape', () => {
  fc.assert(
    fc.property(
      fc.record(
        {
          chat: fc.string({ minLength: 1 }).filter((s) => s.trim().length >= 1),
          embedding: fc
            .string({ minLength: 1 })
            .filter((s) => s.trim().length >= 1),
        },
        { requiredKeys: [] }
      ),
      (fixture) => {
        expect(() => ClientModelsSchema.parse(fixture)).not.toThrow();
      }
    ),
    { verbose: 1 }
  );
});
