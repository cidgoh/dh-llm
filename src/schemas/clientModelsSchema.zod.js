import z from 'zod';

const ClientModelsSchema = z
  .object({
    chat: z.string().trim().min(1).optional(),
    embedding: z.string().trim().min(1).optional(),
  })
  .refine((models) => models.chat || models.embedding, {
    message: 'At least one model must be specified.',
  });

export default ClientModelsSchema;
