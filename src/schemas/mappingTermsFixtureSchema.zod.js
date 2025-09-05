import { z } from 'zod';
import { preprocessStr } from '../utils/preprocessing';

/**
 * @typedef {object} MappingTermsFixture
 * @property {string} slot - Identifies the column in the DH template.
 * @property {number} enumsLen - Number of menu items in the column
 *  identified by {@link slot}.
 * @property {object} terms - Collection of potential values a user could input
 *  into the column identified by {@link slot}.
 * @property {string[]} terms.canonical - Terms that are direct matches to a
 *  subset of the menu items for {@link slot}.
 * @property {string[]} terms.variantSpellingsCaseSpacing - Variations
 *  in spelling, capitalization, or spacing that reference canonical terms.
 * @property {string[]} terms.synonymsAbbreviations - Common synonyms or
 *  abbreviations of canonical terms.
 * @property {string[]} terms.humanErrorsTyposPhonetics - Terms
 *  resulting from misspellings, typos, or phonetic approximations.
 * @property {string[]} terms.semanticallyRelated - Terms that are related
 *  in meaning but not direct matches.
 * @property {string[]} terms.nullLikeValues - Entries representing null,
 *  empty, or placeholder values.
 * @property {string[]} terms.invalidUnrelatedJunk - Values that are
 *  clearly invalid, unrelated, or irrelevant.
 */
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
