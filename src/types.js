/**
 * @typedef {object} DHSchema
 * @property {{[key: string]: { any_of: { range: string }[] }}} slots - Mapping
 *  of slot names to their definitions. We currently only consider slots with
 *  menus. Range values should exist as top level keys in enums.
 * @property {{[key: string]: { permissible_values: string[] }}} enums - Mapping
 *  of enum names to their permissible values.
 */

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

const Types = {};

export default Types;
