import { z } from 'zod';

const MappingTermsSchema = z.strictObject({
  slot: z.string(),
  path: z.string(),
  terms: z.strictObject({
    canonical: z.array(z.string()),
    variantSpellingsCaseSpacing: z.array(z.string()),
    synonymsAbbreviations: z.array(z.string()),
    humanErrorsTyposPhonetics: z.array(z.string()),
    semanticallyRelated: z.array(z.string()),
    nullLikeValues: z.array(z.string()),
    invalidUnrelatedJunk: z.array(z.string()),
  }),
});

export default MappingTermsSchema;
