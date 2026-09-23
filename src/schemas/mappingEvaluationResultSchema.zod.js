import { z } from 'zod';

const MappingEvaluationResultSchema = z.array(
  z.object({
    category: z.string(),
    results: z.array(
      z.object({
        input: z.string(),
        output: z.array(z.string()).min(1),
        transformed: z.boolean(),
        error: z.string().nullable().optional(),
      })
    ),
  })
);

export default MappingEvaluationResultSchema;
