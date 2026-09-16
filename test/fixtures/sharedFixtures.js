/**
 * Shared test fixtures and Fast-Check arbitraries used across test suites.
 * These avoid circular imports and keep domain fixtures consistent.
 */

import fc from 'fast-check';
import parseMappingTermsYaml from '../../src/parsers/mappingTermsYamlParser.js';

/* -------------------------------------------------------------------------- */
/*                               Core Mapping                                 */
/* -------------------------------------------------------------------------- */

/**
 * Arbitrary generator for `MappingRequest` objects.
 */
export const arbMappingRequestFixture = fc.record({
  fieldName: fc.string(),
  fieldDescription: fc.string(),
  inputTerms: fc.array(fc.string()),
  targetTerms: fc.array(fc.string()),
});

/**
 * Arbitrary generator for `MappingResult` objects.
 */
export const arbMappingResultFixture = fc.dictionary(
  fc.string(),
  fc.array(fc.string())
);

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
  }),
});

/**
 * Static fixture: parsed mapping-terms YAML (real dataset).
 */
export const actualMappingTermsFixture = parseMappingTermsYaml(
  'test/fixtures/mapping-terms/canada-covid19/organism.yaml'
);

/**
 * Simplified mapping-terms fixture with a predefined slot and terms.
 */
export const simpleMappingTerms = {
  slot: 'someSlot',
  terms: {
    canonical: ['apple', 'banana'],
    variantSpellingsCaseSpacing: ['Apple', 'BANANA'],
    synonymsAbbreviations: ['appl', 'bnna'],
    humanErrorsTyposPhonetics: [],
    semanticallyRelated: [],
  },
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

/* -------------------------------------------------------------------------- */
/*                                DH-Schema                                   */
/* -------------------------------------------------------------------------- */

/**
 * Arbitrary generator for DHSchema-like objects.
 */
export const arbDHSchemaSchemaFixture = fc.record({
  classes: fc.dictionary(
    fc.string(),
    fc.record(
      {
        slot_usage: fc.dictionary(
          fc.string(),
          fc.record(
            {
              any_of: fc.array(
                fc.record({
                  range: fc.string(),
                })
              ),
            },
            { requiredKeys: [] }
          )
        ),
      },
      { requiredKeys: [] }
    )
  ),
  slots: fc.dictionary(
    fc.string(),
    fc.record(
      {
        description: fc.string(),
        any_of: fc.array(
          fc.record({
            range: fc.string(),
          })
        ),
      },
      { requiredKeys: ['description'] }
    )
  ),
  enums: fc.dictionary(
    fc.string(),
    fc.record({
      permissible_values: fc.dictionary(fc.string(), fc.anything()),
    })
  ),
});

/* -------------------------------------------------------------------------- */
/*                 Mapping candidate and scoring types                        */
/* -------------------------------------------------------------------------- */

export const arbTermCandidatesFixture = arbMappingResultFixture;

export const arbScoredTermCandidatePairFixture = fc.record({
  term: fc.string(),
  candidate: fc.string(),
  score: fc.double({
    min: 0,
    max: 1,
    noNaN: true,
  }),
});
