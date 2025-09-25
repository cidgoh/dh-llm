import { z } from 'zod';

const MappingResultsSchema = z.array(
  z.object({
    category: z.string(),
    results: z.array(
      z.object({
        input: z.string(),
        output: z.string(),
        // TODO remove optional
        success: z.boolean().optional(),
      })
    ),
  })
);

export default MappingResultsSchema;
