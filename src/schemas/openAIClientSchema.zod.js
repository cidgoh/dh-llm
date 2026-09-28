import { z } from 'zod';

const FunctionSchema = z.custom((value) => typeof value === 'function');

const OpenAIClientSchema = z.object({
  responses: z.object({
    create: FunctionSchema,
  }),
  embeddings: z.object({
    create: FunctionSchema,
  }),
});

export default OpenAIClientSchema;
