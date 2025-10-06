import { z } from 'zod';

// TODO allow ranked output--or maybe always array? idk
const MappingTermsResultsSchema = z.array(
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

export default MappingTermsResultsSchema;
