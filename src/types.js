// TODO remove unused types
// TODO finalize organization
// TODO re-check downstream references
// TODO rename MappingEvaluation* to MappingEvaluation*

// -----------------------------------------------------------------------------
// Core mapping types
// -----------------------------------------------------------------------------

/**
 * @typedef {object} MappingRequest
 * @description
 * Core request object sent to mapping algorithms. Application-specific input
 * data formats, including DataHarmonizer and {@link MappingEvaluation} inputs,
 * should be adapted into this format before being passed to a mapping
 * algorithm.
 * @property {string} fieldName
 * Name identifying the type of data being mapped.
 * @property {string} fieldDescription
 * Human-readable description of the data represented by the field.
 * @property {string[]} inputTerms
 * Terms to map.
 * @property {string[]} targetTerms
 * Terms that input terms may be mapped to.
 * @example
 * {
 *  fieldName: 'country',
 *  fieldDescription: 'Country where the sample was collected.',
 *  inputTerms: ['Canada', 'USA', 'United States of America'],
 *  targetTerms: ['Canada', 'United States']
 * }
 */

/**
 * @typedef {{[term: string]: string[]}} MappingResult
 * @description
 * Core result object produced by mapping algorithms, when provided a
 * {@link MappingRequest}. The keys of this object correspond to the
 * {@link MappingRequest} `inputTerms`, and the values are lists of mapping
 * candidates from the {@link MappingRequest} `targetTerms`. Better-ranked
 * candidates should appear earlier in each list. An empty array indicates that
 * no mapping was found.
 *
 * If applications require a specific output format, that application-specific
 * format should be adapted from {@link MappingResult}.
 * @example
 * {
 *   "canada": ["Canada", "CAN", "Canadian"],
 *   "usa": ["United States", "USA", "US"]
 * }
 */

// -----------------------------------------------------------------------------
// DataHarmonizer types
// -----------------------------------------------------------------------------

/**
 * @typedef {object} DHSchema
 * @description
 *  Represents a subset of data from a schema defined by the
 *  {@link https://github.com/cidgoh/DataHarmonizer|DataHarmonizer}.
 * @property {DHClasses} classes - Schema {@link DHClasses} value.
 * @property {DHSlots} slots - Schema {@link DHSlots} value.
 * @property {DHEnums} enums - Schema {@link DHEnums} value.
 * @example
 * // One slot and one enum from pha4ge
 * {
 *   'slots': {
 *     'prior_sarscov2_infection': {
 *       'description': 'Whether there was prior SARS-CoV-2 infection.'
 *       'any_of': [
 *         { 'range': 'PriorSarsCov2InfectionMenu' },
 *         { 'range': 'NullValueMenu' },
 *       ]
 *     }
 *   },
 *   'enums': {
 *     'PriorSarsCov2InfectionMenu': {
 *       'permissible_values': {
 *         'Prior infection [GENEPIO:0100234]': 'foo'
 *         'No prior infection [GENEPIO:0100236]': 'bar'
 *       }
 *     }
 *   }
 * }
 */

/**
 * @typedef {{[key:string]: DHClass}} DHClasses
 * @description
 *  Mapping of class names to {@link DHClass} values.
 */

/**
 * @typedef {object} DHClass
 * @description
 *  Represents a "class" within the
 *  {@link https://github.com/cidgoh/DataHarmonizer|DataHarmonizer}.
 * @property {{[key: string]: {any_of?: DHAnyOf}}} slot_usage
 *  Object that provides additional `any_of` values for slot that may not be in
 *  the schema {@DHSlot} values. The outer keys are slot names.
 */

/**
 * @typedef {{[key: string]: DHSlot}} DHSlots
 * @description
 *  Mapping of slot names to {@link DHSlot} values.
 */

/**
 * @typedef {object} DHSlot
 * @description
 *  Represents a "slot" or column within the
 *  {@link https://github.com/cidgoh/DataHarmonizer|DataHarmonizer}.
 * @property {DHSlotDescription} description
 *  Slot {@link DHSlotDescription} value.
 * @property {DHAnyOf} [any_of]
 *  Optional slot {@link DHAnyOf} value.
 */

/**
 * @typedef {string} DHSlotDescription
 * @description
 *  Human-readable description of a {@link DHSlot}.
 */

/**
 * @typedef {{range: string}[]} DHAnyOf
 * @description
 *  Acceptable value "types" for a {@link DHSlot}. Ideally, these types should
 *  point to enumerations from the same schema. In other words, the value
 *  of each object should equal a {@link DHEnums} key (enumeration name) from
 *  the same schema.
 */

/**
 * @typedef {{[key: string]: DHEnum}} DHEnums
 * @description
 *  Mapping of enumeration names to {@link DHEnum} values.
 */

/**
 * @typedef {{permissible_values: {[key: string]: any}}} DHEnum
 * @description
 *  Represents an "enumeration" within the
 *  {@link https://github.com/cidgoh/DataHarmonizer|DataHarmonizer}.
 * @property {{[key: string]: any}} permissible_values
 *  The keys of this object represent the values of this enumeration.
 */

// -----------------------------------------------------------------------------
// Mapping evaluation types
// -----------------------------------------------------------------------------

/**
 * @typedef {object} MappingEvaluation
 * @description
 *  Represents a structured set of example input terms for a given
 *  {@link DHSchema} slot.
 *
 *  This object is primarily used for testing and evaluation of mapping
 *  strategies. It groups together different kinds of values a user might enter
 *  into a single DataHarmonizer column (slot), including valid terms,
 *  variations, and invalid inputs.
 * @property {string} slot - Identifies a column in a {@link DHSchema}.
 * @property {number} path - Path to the {@link DHSchema} YAML file.
 * @property {object} terms - Collection of potential values a user could input
 *  into the column identified by `slot`.
 * @property {string[]} terms.canonical - Terms that are direct matches to a
 *  subset of the menu items for `slot`, or other valid values.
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

/**
 * @typedef {object} MappingEvaluationTermResult
 * @description
 *  A single mapping result for a given input term within a category.
 * @property {string} input - The raw input term.
 * @property {string[]} output - Array of resolved output terms. First one
 *  should be the best match.
 * @property {boolean} transformed - Whether the input was transformed/mapped.
 * @property {string|null} [error] - Optional error message when mapping fails.
 */

/**
 * @typedef {object} MappingEvaluationCategoryResult
 * @description
 *  A category block containing mapping results for a group of inputs.
 * @property {string} category
 *  Name of the category.
 * @property {MappingEvaluationTermResult[]} results
 *  Array of mapping results for that category.
 */

/**
 * @typedef {MappingEvaluationCategoryResult[]} MappingEvaluationResult
 * @description
 *  A collection of mapping results grouped by category.
 *  Each category contains the mapping outputs for its inputs.
 * @example
 * [
 *   {
 *     category: "canonical",
 *     results: [
 *       { input: "Canada", output: ["Canada"], transformed: true, error: null }
 *     ]
 *   }
 * ]
 */

/**
 * @typedef {object} MappingEvaluationResultComparableOutput
 * @description
 *  A flattened record extracted from {@link MappingEvaluationResult} for RBO
 *  comparison.
 * @property {string} category - The category name this result belongs to.
 * @property {string} input - The original input string for the mapping.
 * @property {string[]} output - The ranked output list to compare with RBO.
 * @example { category: "canonical", input: "Canada", output: ["Canada"]}
 */

/**
 * @typedef {object} RBOScoreRecord
 * @description
 *  A flattened record containing an RBO score and the corresponding received
 *  and expected outputs for a specific category/input pair.
 * @property {string} category - The category name this result belongs to.
 * @property {string} input - The original input string for the mapping.
 * @property {number} score - The computed RBO score between received and
 *  expected outputs.
 * @property {string[]} received - The ranked output list produced by the
 *  matcher.
 * @property {string[]} expected - The ranked output list from the expected
 *  snapshot.
 * @example
 *  {
 *    category: "canonical",
 *    input: "Canada",
 *    score: 0.85,
 *    received: ["Canada", "CAN"],
 *    expected: ["Canada"]
 *  }
 */

/**
 * Creates a mapping from slot names to {@link DHSlotDescription} values.
 * Derived from {@link DHSchema} `slots`.
 * @typedef {{[key: string]: string}} DHSlotDescriptions
 * @example
 * // Extracted from the DHSchema example:
 * {
 *   'prior_sarscov2_infection':
 *    'Whether there was prior SARS-CoV-2 infection.',
 *   'collection_date':
 *    'Date when the specimen was collected.'
 * }
 */

/**
 * Creates a mapping from {@link DHSchema} `slots` to the permissible values
 * defined in their associated `enums`. Only includes `slots` whose `range`
 * refers to an existing enum with at least one permissible value.
 * @typedef {{[key: string]: string[] }} PermissibleVals
 * @example
 * // Extracted from the DHSchema example:
 * {
 *   'prior_sarscov2_antiviral_treatment': [
 *    'Prior infection [GENEPIO:0100234]',
 *    'No prior infection [GENEPIO:0100236]'
 *   ]
 * }
 */

// -----------------------------------------------------------------------------
// Mapping candidate and scoring types
// Intermediate representations of candidate target terms and associated scores
// used throughout mapping algorithms.
// -----------------------------------------------------------------------------

/**
 * Candidate target terms grouped by input term.
 * @typedef {{[term: string]: string[]}} TermCandidates
 * @example
 * {
 *   "canada": ["Canada", "CAN"],
 *   "usa": ["United States"]
 * }
 */

/**
 * Candidate target terms from multiple mapping outputs.
 * @typedef {TermCandidates[]} TermCandidateOutputs
 * @example
 * [
 *   {
 *     "canada": ["Canada", "CAN"],
 *     "usa": ["United States"]
 *   },
 *   {
 *     "canada": ["CAN", "Canada"],
 *     "usa": ["United States"]
 *   }
 * ]
 */

/**
 * Scores for candidate target terms grouped by input term.
 *
 * Each candidate is associated with a numeric score.
 * @typedef {{[term: string]:
 *            {[candidate: string]: number}}} TermCandidateScores
 * @example
 * {
 *   "canada": {
 *     "Canada": 0.95,
 *     "CAN": 0.72
 *   },
 *   "usa": {
 *     "United States": 0.93
 *   }
 * }
 */

/**
 * A single input term paired with one candidate target term, flattened from
 * {@link TermCandidates}.
 * @typedef {{term: string, candidate: string}} TermCandidatePair
 * @example
 * { term: "canada", candidate: "Canada" }
 */

/**
 * A collection of {@link TermCandidatePair} values.
 * @typedef {TermCandidatePair[]} TermCandidatePairs
 * @example
 * [
 *   { term: "canada", candidate: "Canada" },
 *   { term: "canada", candidate: "CAN" },
 *   { term: "usa", candidate: "United States" }
 * ]
 */

/**
 * A collection of {@link TermCandidatePairs} collections.
 * @typedef {TermCandidatePairs[]} TermCandidatePairCollection
 * @example
 * [
 *   [
 *     { term: "canada", candidate: "Canada" },
 *     { term: "canada", candidate: "CAN" }
 *   ],
 *   [
 *     { term: "canada", candidate: "Canada" },
 *     { term: "canada", candidate: "CAN" }
 *   ]
 * ]
 */

/**
 * A {@link TermCandidatePair} with an associated score.
 * @typedef {{term: string,
 *            candidate: string,
 *            score: number}} ScoredTermCandidatePair
 * @example
 * { term: "canada", candidate: "Canada", score: 0.98 }
 */

/**
 * A collection of {@link ScoredTermCandidatePair} values.
 * @typedef {ScoredTermCandidatePair[]} ScoredTermCandidatePairs
 * @example
 * [
 *   { term: "canada", candidate: "Canada", score: 0.98 },
 *   { term: "canada", candidate: "CAN", score: 0.72 }
 * ]
 */

/**
 * A collection of {@link ScoredTermCandidatePairs} collections.
 * @typedef {ScoredTermCandidatePairs[]} ScoredTermCandidatePairCollection
 * @example
 * [
 *   [
 *     { term: "canada", candidate: "Canada", score: 0.98 },
 *     { term: "canada", candidate: "CAN", score: 0.72 }
 *   ],
 *   [
 *     { term: "canada", candidate: "Canada", score: 0.96 },
 *     { term: "canada", candidate: "CAN", score: 0.76 }
 *   ]
 * ]
 */

// TODO decide if these variables should be closer to their jsdoc, in their
//  respective sections

const Types = {};

/** @type {DHSchema} */
Types.DHSchema = null;

/** @type {DHClasses} */
Types.DHClasses = null;

/** @type {DHClass} */
Types.DHClass = null;

/** @type {DHSlots} */
Types.DHSlots = null;

/** @type {DHSlot} */
Types.DHSlot = null;

/** @type {DHSlotDescription} */
Types.DHSlotDescription = null;

/** @type {DHAnyOf} */
Types.DHAnyOf = null;

/** @type {DHEnums} */
Types.DHEnums = null;

/** @type {DHEnum} */
Types.DHEnum = null;

/** @type {MappingRequest} */
Types.MappingRequest = null;

/** @type {MappingResult} */
Types.MappingResult = null;

/** @type {MappingEvaluation} */
Types.MappingEvaluation = null;

/** @type {MappingEvaluationResult} */
Types.MappingEvaluationResult = null;

/** @type {MappingEvaluationResultComparableOutput} */
Types.MappingEvaluationResultComparableOutput = null;

/** @type {RBOScoreRecord} */
Types.RBOScoreRecord = null;

/** @type {DHSlotDescriptions} */
Types.DHSlotDescriptions = null;

/** @type {PermissibleVals} */
Types.PermissibleVals = null;

/** @type {TermCandidates} */
Types.TermCandidates = null;

/** @type {TermCandidateOutputs} */
Types.TermCandidateOutputs = null;

/** @type {TermCandidateScores} */
Types.TermCandidateScores = null;

/** @type {TermCandidatePair} */
Types.TermCandidatePair = null;

/** @type {TermCandidatePairs} */
Types.TermCandidatePairs = null;

/** @type {TermCandidatePairCollection} */
Types.TermCandidatePairCollection = null;

/** @type {ScoredTermCandidatePair} */
Types.ScoredTermCandidatePair = null;

/** @type {ScoredTermCandidatePairs} */
Types.ScoredTermCandidatePairs = null;

/** @type {ScoredTermCandidatePairCollection} */
Types.ScoredTermCandidatePairCollection = null;

export default Types;
