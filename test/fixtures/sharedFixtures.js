/**
 * Shared test fixtures and Fast-Check arbitraries used across test suites.
 * These avoid circular imports and keep domain fixtures consistent.
 */

import fc from 'fast-check';
import parseMappingEvaluationYaml from '../../src/parsers/mappingEvaluationYamlParser.js';

// fast-check strips '__proto__'
export const stringArb = fc.string().filter((value) => value !== '__proto__');

/* -------------------------------------------------------------------------- */
/*                               Core Mapping                                 */
/* -------------------------------------------------------------------------- */

/**
 * Arbitrary generator for `MappingRequest` objects.
 */
export const arbMappingRequestFixture = fc.record({
  fieldName: stringArb,
  fieldDescription: stringArb,
  inputTerms: fc.array(stringArb),
  targetTerms: fc.array(stringArb),
});

/**
 * Arbitrary generator for `MappingResult` objects.
 */
export const arbMappingResultFixture = fc.dictionary(
  stringArb,
  fc.array(stringArb)
);

/* -------------------------------------------------------------------------- */
/*                          Mapping Evaluation                                */
/* -------------------------------------------------------------------------- */

/**
 * Arbitrary generator for MappingEvaluation objects.
 */
export const arbMappingEvaluationFixture = fc.record({
  slot: stringArb,
  terms: fc.record({
    canonical: fc.array(stringArb),
    variantSpellingsCaseSpacing: fc.array(stringArb),
    synonymsAbbreviations: fc.array(stringArb),
    humanErrorsTyposPhonetics: fc.array(stringArb),
    semanticallyRelated: fc.array(stringArb),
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
    category: stringArb,
    results: fc.array(
      fc.record({
        input: stringArb,
        output: fc.array(stringArb, { minLength: 1 }),
        transformed: fc.boolean(),
        error: fc.option(stringArb),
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
    stringArb,
    fc.record(
      {
        slot_usage: fc.dictionary(
          stringArb,
          fc.record(
            {
              any_of: fc.array(
                fc.record({
                  range: stringArb,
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
    stringArb,
    fc.record(
      {
        description: stringArb,
        any_of: fc.array(
          fc.record({
            range: stringArb,
          })
        ),
      },
      { requiredKeys: ['description'] }
    )
  ),
  enums: fc.dictionary(
    stringArb,
    fc.record({
      permissible_values: fc.dictionary(stringArb, fc.anything()),
    })
  ),
});

/* -------------------------------------------------------------------------- */
/*                 Mapping candidate and scoring types                        */
/* -------------------------------------------------------------------------- */

export const arbTermCandidatesFixture = arbMappingResultFixture;

export const arbScoredTermCandidatePairFixture = fc.record({
  term: stringArb,
  candidate: stringArb,
  score: fc.double({
    min: 0,
    max: 1,
    noNaN: true,
  }),
});
