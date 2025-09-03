import { z } from 'zod';

// TODO incorporate pre-processing here via transform calls to other fns
const TermsFixtureSchema = z.strictObject({
  slot: z.string(),
  'enums-len': z.int().nonnegative(),
  terms: z.object({
    canonical: z.array(z.string()),
    'variant spellings, case, spacing': z.array(z.string()),
    'synonyms and abbreviations': z.array(z.string()),
    'human errors, typos, and phonetics': z.array(z.string()),
    'semantically related': z.array(z.string()),
    'null-like values': z.array(z.string()),
    'invalid, unrelated, and junk': z.array(z.string()),
  }),
});

export default TermsFixtureSchema;
