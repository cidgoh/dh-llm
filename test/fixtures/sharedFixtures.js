/**
 * Shared test fixtures and Fast-Check arbitraries used across test suites.
 * These avoid circular imports and keep domain fixtures consistent.
 */

import fs from 'fs';
import fc from 'fast-check';
import parseMappingEvaluationYaml from '../../src/parsers/mappingEvaluationYamlParser.js';

// fast-check strips '__proto__'
export const arbString = fc.string().filter((value) => value !== '__proto__');

/* -------------------------------------------------------------------------- */
/*                               Core Mapping                                 */
/* -------------------------------------------------------------------------- */

/**
 * Arbitrary generator for `MappingRequest` objects.
 */
export const arbMappingRequestFixture = fc.record({
  fieldName: arbString,
  fieldDescription: arbString,
  inputTerms: fc.array(arbString),
  targetTerms: fc.array(arbString),
});

/**
 * Arbitrary generator for `MappingResult` objects.
 */
export const arbMappingResultFixture = fc.dictionary(
  arbString,
  fc.array(arbString)
);

/* -------------------------------------------------------------------------- */
/*                          Mapping Evaluation                                */
/* -------------------------------------------------------------------------- */

/**
 * Arbitrary generator for MappingEvaluation objects.
 */
export const arbMappingEvaluationFixture = fc.record({
  slot: arbString,
  terms: fc.record({
    canonical: fc.array(arbString),
    variantSpellingsCaseSpacing: fc.array(arbString),
    synonymsAbbreviations: fc.array(arbString),
    humanErrorsTyposPhonetics: fc.array(arbString),
    semanticallyRelated: fc.array(arbString),
  }),
});

/**
 * Static fixture: parsed mapping-evaluation YAML (real dataset).
 */
export const actualMappingEvaluationFixture = parseMappingEvaluationYaml(
  fs.readFileSync(
    'test/fixtures/mapping-evaluation/canada-covid19/organism.yaml',
    'utf-8'
  )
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
    category: arbString,
    results: fc.array(
      fc.record({
        input: arbString,
        output: fc.array(arbString, { minLength: 1 }),
        transformed: fc.boolean(),
        error: fc.option(arbString),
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
    arbString,
    fc.record(
      {
        slot_usage: fc.dictionary(
          arbString,
          fc.record(
            {
              any_of: fc.array(
                fc.record({
                  range: arbString,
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
    arbString,
    fc.record(
      {
        description: arbString,
        any_of: fc.array(
          fc.record({
            range: arbString,
          })
        ),
      },
      { requiredKeys: ['description'] }
    )
  ),
  enums: fc.dictionary(
    arbString,
    fc.record({
      permissible_values: fc.dictionary(arbString, fc.anything()),
    })
  ),
});

/* -------------------------------------------------------------------------- */
/*                 Mapping candidate and scoring types                        */
/* -------------------------------------------------------------------------- */

export const arbTermCandidatesFixture = arbMappingResultFixture;

export const arbScoredTermCandidatePairFixture = fc.record({
  term: arbString,
  candidate: arbString,
  score: fc.double({
    min: 0,
    max: 1,
    noNaN: true,
  }),
});
