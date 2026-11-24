import fc from 'fast-check';
import ClientModelsSchema from '../../src/schemas/clientModelsSchema.zod.js';

const chatArb = fc.record({
  chat: fc.string({ minLength: 1 }).filter((s) => s.trim().length >= 1),
});

const embeddingArb = fc.record({
  embedding: fc.string({ minLength: 1 }).filter((s) => s.trim().length >= 1),
});

const clientModelsArb = fc.oneof(
  chatArb,
  embeddingArb,
  fc.record({
    chat: chatArb.map(({ chat }) => chat),
    embeddings: embeddingArb.map(({ embedding }) => embedding),
  })
);

test('Valid ClientModelsSchema shape', () => {
  fc.assert(
    fc.property(clientModelsArb, (fixture) => {
      expect(() => ClientModelsSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
