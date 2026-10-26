import fc from 'fast-check';
import OpenAIClientSchema from '../../src/schemas/openAIClientSchema.zod.js';

const arbOpenAIClientSchema = fc.record({
  responses: fc.record({
    create: fc.func(fc.anything()),
  }),
  embeddings: fc.record({
    create: fc.func(fc.anything()),
  }),
});

test('Valid OpenAIClientSchema shape', () => {
  fc.assert(
    fc.property(arbOpenAIClientSchema, (fixture) => {
      expect(() => OpenAIClientSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
