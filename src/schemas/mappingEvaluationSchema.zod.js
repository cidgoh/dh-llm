import { z } from 'zod';

const MappingEvaluationSchema = z.strictObject({
  slot: z.string(),
  terms: z.strictObject({
    canonical: z.array(z.string()),
    variantSpellingsCaseSpacing: z.array(z.string()),
    synonymsAbbreviations: z.array(z.string()),
    humanErrorsTyposPhonetics: z.array(z.string()),
    semanticallyRelated: z.array(z.string()),
  }),
});

export default MappingEvaluationSchema;
