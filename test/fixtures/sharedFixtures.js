/**
 * Shared test fixtures and Fast-Check arbitraries used across test suites.
 * These avoid circular imports and keep domain fixtures consistent.
 */

import fc from 'fast-check';
import parseMappingEvaluationYaml from '../../src/parsers/mappingEvaluationYamlParser.js';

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
/*                          Mapping Evaluation                                */
/* -------------------------------------------------------------------------- */

/**
 * Arbitrary generator for MappingEvaluation objects.
 */
export const arbMappingEvaluationFixture = fc.record({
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
 * Static fixture: parsed mapping-evaluation YAML (real dataset).
 */
export const actualMappingEvaluationFixture = parseMappingEvaluationYaml(
  'test/fixtures/mapping-evaluation/canada-covid19/organism.yaml'
);

/**
 * Simplified mapping-evaluation fixture with a predefined slot and terms.
 */
export const simpleMappingEvaluation = {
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
/*                      Mapping Evaluation Results                            */
/* -------------------------------------------------------------------------- */

/**
 * Arbitrary generator for a single MappingEvaluationResult object.
 */
export const arbMappingEvaluationResultFixture = fc.array(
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
