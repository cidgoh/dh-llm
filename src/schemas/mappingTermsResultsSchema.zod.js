import { z } from 'zod';

// TODO allow ranked output--or maybe always array? idk
const MappingTermsResultsSchema = z.array(
  z.object({
    category: z.string(),
    results: z.array(
      z.object({
        input: z.string(),
        output: z.string(),
        transformed: z.boolean(),
        error: z.string().nullable().optional(),
      })
    ),
  })
);

export default MappingTermsResultsSchema;
