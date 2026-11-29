const Types = {};

// -----------------------------------------------------------------------------
// LLM client types
// -----------------------------------------------------------------------------

/**
 * Client supporting the OpenAI-compatible Chat Completions API.
 * @typedef {object} ChatCompletionsClient
 * @property {object} chat
 * Chat API interface.
 * @property {object} chat.completions
 * Chat Completions API interface.
 * @property {Function} chat.completions.create
 * Function for creating chat completions.
 */

/** @type {ChatCompletionsClient} */
Types.ChatCompletionsClient = null;

/**
 * Client supporting the OpenAI-compatible Embeddings API.
 * @typedef {object} EmbeddingsClient
 * @property {object} embeddings
 * Embeddings API interface.
 * @property {Function} embeddings.create
 * Function for generating embeddings.
 */

/** @type {EmbeddingsClient} */
Types.EmbeddingsClient = null;

/**
 * Client supporting one or both of the OpenAI-compatible Chat Completions and
 * Embeddings APIs.
 * @typedef {ChatCompletionsClient | EmbeddingsClient} LlmClient
 */

/** @type {LlmClient} */
Types.LlmClient = null;

/**
 * @typedef {string} ChatCompletionsModel
 * Chat Completions model identifier.
 */

/** @type {ChatCompletionsModel} */
Types.ChatCompletionsModel = null;

/**
 * @typedef {string} EmbeddingsModel
 * Embeddings model identifier.
 */

/** @type {EmbeddingsModel} */
Types.EmbeddingsModel = null;

/**
 * Model identifiers for Chat Completions and Embeddings APIs.
 * @typedef {object} ClientModels
 * @property {ChatCompletionsModel} [chat] See {@link ChatCompletionsModel}.
 * @property {EmbeddingsModel} [embedding] See {@link EmbeddingsModel}.
 */

/** @type {ClientModels} */
Types.ClientModels = null;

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

/** @type {MappingRequest} * */
Types.MappingRequest = null;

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

/** @type {MappingResult} * */
Types.MappingResult = null;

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

/** @type {DHSchema} * */
Types.DHSchema = null;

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

/** @type {DHSlot} */
Types.DHSlot = null;

/**
 * @typedef {string} DHSlotDescription
 * @description
 *  Human-readable description of a {@link DHSlot}.
 */

/** @type {DHSlotDescription} */
Types.DHSlotDescription = null;

/**
 * @typedef {{range: string}[]} DHAnyOf
 * @description
 *  Acceptable value "types" for a {@link DHSlot}. Ideally, these types should
 *  point to enumerations from the same schema. In other words, the value
 *  of each object should equal a {@link DHEnums} key (enumeration name) from
 *  the same schema.
 */

/** @type {DHAnyOf} */
Types.DHAnyOf = null;

/**
 * @typedef {{[key: string]: DHEnum}} DHEnums
 * @description
 *  Mapping of enumeration names to {@link DHEnum} values.
 */

/** @type {DHEnums} */
Types.DHEnums = null;

/**
 * @typedef {{permissible_values: {[key: string]: any}}} DHEnum
 * @description
 *  Represents an "enumeration" within the
 *  {@link https://github.com/cidgoh/DataHarmonizer|DataHarmonizer}.
 * @property {{[key: string]: any}} permissible_values
 *  The keys of this object represent the values of this enumeration.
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

/** @type {DHSlotDescriptions} */
Types.DHSlotDescriptions = null;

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

/** @type {PermissibleVals} */
Types.PermissibleVals = null;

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

/** @type {MappingEvaluation} */
Types.MappingEvaluation = null;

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

/** @type {MappingEvaluationResult} */
Types.MappingEvaluationResult = null;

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

/** @type {TermCandidates} */
Types.TermCandidates = null;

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

/** @type {TermCandidateOutputs} */
Types.TermCandidateOutputs = null;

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

/** @type {TermCandidateScores} */
Types.TermCandidateScores = null;

/**
 * A single input term paired with one candidate target term, flattened from
 * {@link TermCandidates}.
 * @typedef {{term: string, candidate: string}} TermCandidatePair
 * @example
 * { term: "canada", candidate: "Canada" }
 */

/** @type {TermCandidatePair} */
Types.TermCandidatePair = null;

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

/** @type {TermCandidatePairs} */
Types.TermCandidatePairs = null;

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

/** @type {TermCandidatePairCollection} */
Types.TermCandidatePairCollection = null;

/**
 * A {@link TermCandidatePair} with an associated score.
 * @typedef {{term: string,
 *            candidate: string,
 *            score: number}} ScoredTermCandidatePair
 * @example
 * { term: "canada", candidate: "Canada", score: 0.98 }
 */

/** @type {ScoredTermCandidatePair} */
Types.ScoredTermCandidatePair = null;

/**
 * A collection of {@link ScoredTermCandidatePair} values.
 * @typedef {ScoredTermCandidatePair[]} ScoredTermCandidatePairs
 * @example
 * [
 *   { term: "canada", candidate: "Canada", score: 0.98 },
 *   { term: "canada", candidate: "CAN", score: 0.72 }
 * ]
 */

/** @type {ScoredTermCandidatePairs} */
Types.ScoredTermCandidatePairs = null;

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

// -----------------------------------------------------------------------------
// Rank-biased overlap (RBO) types
// Intermediate representations used to compare ranked mapping results against
// golden snapshots, including input/output pairs and similarity scores.
// -----------------------------------------------------------------------------

/**
 * @typedef {object} RBOComparableOutput
 * @description
 * An input term and its ranked mapping candidates, used for RBO comparison.
 * @property {string} input - The original input term.
 * @property {string[]} output - Ranked mapping candidates.
 * @example
 * { input: "Canada", output: ["Canada", "CAN"] }
 */

/** @type {RBOComparableOutput} */
Types.RBOComparableOutput = null;

/**
 * @typedef {RBOComparableOutput[]} RBOComparableOutputs
 */

/** @type {RBOComparableOutputs} */
Types.RBOComparableOutputs = null;

/**
 * @typedef {object} RBOScoreRecord
 * @description
 * An RBO comparison score for a single input term.
 * @property {string} input - The original input term.
 * @property {number} score - RBO similarity score.
 * @property {string[]} received - Ranked candidates from the current result.
 * @property {string[]} expected - Ranked candidates from the golden result.
 * @example
 *  {
 *    input: "Canada",
 *    score: 0.85,
 *    received: ["Canada", "CAN"],
 *    expected: ["Canada"]
 *  }
 */

/** @type {RBOScoreRecord} */
Types.RBOScoreRecord = null;

/**
 * @typedef {RBOScoreRecord[]} RBOScoreRecords
 */

/** @type {RBOScoreRecords} */
Types.RBOScoreRecords = null;

export default Types;
