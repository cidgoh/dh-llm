import { z } from 'zod';
import { preprocessStr } from '../utils/preprocessing';

const MappingTermsFixtureSchema = z
  .strictObject({
    slot: z.string(),
    enumsLen: z.int().nonnegative(),
    terms: z.strictObject({
      canonical: z.array(z.string()),
      variantSpellingsCaseSpacing: z.array(z.string()),
      synonymsAbbreviations: z.array(z.string()),
      humanErrorsTyposPhonetics: z.array(z.string()),
      semanticallyRelated: z.array(z.string()),
      nullLikeValues: z.array(z.string()),
      invalidUnrelatedJunk: z.array(z.string()),
    }),
  })
  .refine((data) => data.enumsLen >= data.terms.canonical.length)
  .transform((data) => ({
    ...data,
    terms: Object.fromEntries(
      Object.entries(data.terms).map(([key, valArr]) => [
        key,
        valArr.map(preprocessStr),
      ])
    ),
  }));

export default MappingTermsFixtureSchema;
