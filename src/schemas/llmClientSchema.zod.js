import z from 'zod';

const FunctionSchema = z.custom((value) => typeof value === 'function');

const LLMClientSchema = z
  .object({
    chat: z
      .object({
        completions: z.object({
          create: FunctionSchema,
        }),
      })
      .optional(),
    embeddings: z
      .object({
        create: FunctionSchema,
      })
      .optional(),
  })
  .refine((client) => client.chat || client.embeddings, {
    message: 'Client must support Chat Completions or Embeddings.',
  });

export default LLMClientSchema;
