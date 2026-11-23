import z from 'zod';

const ClientModelsSchema = z.strictObject({
  chat: z.string().trim().min(1).optional(),
  embedding: z.string().trim().min(1).optional(),
});

export default ClientModelsSchema;
