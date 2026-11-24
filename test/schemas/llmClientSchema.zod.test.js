import fc from 'fast-check';
import LLMClientSchema from '../../src/schemas/llmClientSchema.zod.js';

const chatArb = fc.record({
  chat: fc.record({
    completions: fc.record({
      create: fc.func(fc.anything()),
    }),
  }),
});

const embeddingsArb = fc.record({
  embeddings: fc.record({
    create: fc.func(fc.anything()),
  }),
});

const llmClientArb = fc.oneof(
  chatArb,
  embeddingsArb,
  fc.record({
    chat: chatArb.map(({ chat }) => chat),
    embeddings: embeddingsArb.map(({ embeddings }) => embeddings),
  })
);

test('Valid LLMClientSchema shape', () => {
  fc.assert(
    fc.property(llmClientArb, (fixture) => {
      expect(() => LLMClientSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
