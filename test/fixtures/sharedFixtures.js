/**
 * Shared test fixtures and Fast-Check arbitraries used across test suites.
 * These avoid circular imports and keep domain fixtures consistent.
 */

import fc from 'fast-check';
import parseMappingTermsResultsJSON from '../helpers/mappingTermsResultsParser';
import parseMappingTermsYaml from '../../src/parsers/mappingTermsYamlParser';

/* -------------------------------------------------------------------------- */
/*                               Mapping Terms                                */
/* -------------------------------------------------------------------------- */

/**
 * Arbitrary generator for MappingTerms objects.
 */
export const arbMappingTermsFixture = fc.record({
  slot: fc.string(),
  terms: fc.record({
    canonical: fc.array(fc.string()),
    variantSpellingsCaseSpacing: fc.array(fc.string()),
    synonymsAbbreviations: fc.array(fc.string()),
    humanErrorsTyposPhonetics: fc.array(fc.string()),
    semanticallyRelated: fc.array(fc.string()),
    nullLikeValues: fc.array(fc.string()),
    invalidUnrelatedJunk: fc.array(fc.string()),
  }),
});

/**
 * Static fixture: parsed mapping-terms YAML (real dataset).
 */
export const actualMappingTermsFixture = parseMappingTermsYaml(
  'test/fixtures/mapping-terms/canada-covid19/organism.yaml'
);

/**
 * Simplified mapping-terms fixture with a predefined slot.
 */
export const simpleMappingTerms = {
  ...actualMappingTermsFixture,
  slot: 'someSlot',
};

/* -------------------------------------------------------------------------- */
/*                           Mapping Terms Results                            */
/* -------------------------------------------------------------------------- */

/**
 * Arbitrary generator for a single MappingTermsResults object.
 */
export const arbMappingTermsResultsFixture = fc.array(
  fc.record({
    category: fc.string(),
    results: fc.array(
      fc.record({
        input: fc.string(),
        output: fc.array(fc.string(), { minLength: 1 }),
        transformed: fc.boolean(),
        error: fc.option(fc.string()),
      })
    ),
  })
);

/**
 * Static fixture: parsed MappingTermsResults JSON (real dataset).
 */
export const actualMappingTermsResultsFixture = parseMappingTermsResultsJSON(
  'test/golden/mappingTermsResolver/' +
    'canada-covid19/organism/organism.fuzzyMap.json'
);

/* -------------------------------------------------------------------------- */
/*                                DH-Schema                                   */
/* -------------------------------------------------------------------------- */

/**
 * Arbitrary generator for DHSchema-like objects.
 */
export const arbDHSchemaSchemaFixture = fc.record({
  slots: fc.dictionary(
    fc.string(),
    fc.record({
      description: fc.string(),
      any_of: fc.array(
        fc.record({
          range: fc.string(),
        })
      ),
    })
  ),
  enums: fc.dictionary(
    fc.string(),
    fc.record({
      permissible_values: fc.dictionary(fc.string(), fc.anything()),
    })
  ),
});
