import { OpenAI } from 'openai';
import MappingRequestSchema from '../schemas/mappingRequestSchema.zod.js';
import MappingTermsSchema from '../schemas/mappingTermsSchema.zod.js';
import Types from '../types.js';
import createOpenAIClient from '../lib/openaiClient.js';
import embeddingCosineSimilaritiesFn from '../mappings/mappingTerms/embeddingsCosineSimilarities.js';
import embedLlmMapFn from '../mappings/mappingTerms/embedLlmMap.js';
import fuzzyMapFn from '../mappings/singleInputTerm/fuzzyMapping.js';
import llmMapFn from '../mappings/mappingTerms/llmMapping.js';
import mappingTermsResultsFromMappingResult from '../mappings/mappingTermsResultsFromMappingResult.js';
import normalizedExactMapFn from '../mappings/singleInputTerm/normalizedExactMapping.js';
import parsePermissibleVals from '../parsers/permissibleValsParser.js';
import parseSlotDescriptions from '../parsers/slotDescriptionsParser.js';

// TODO remove unnecessary state variables

/**
 * Resolves {@link Types.MappingTerms} against {@link Types.DHSchema} target
 * vocabularies.
 */
export default class MappingTermsResolver {
  /**
   * Names of mapping functions available for this resolver.
   * @type {string[]}
   */
  static mappingFns = [
    'normalizedExactMap',
    'fuzzyMap',
    'embeddingCosineSimilarities',
    'llmMap',
    'embedLlmMap',
  ];

  /**
   * Initializes a MappingTerms resolver.
   * @param {Types.MappingTerms} mappingTerms - MappingTerms to resolve.
   * @param {Types.DHSchema} dhSchema
   *   DH schema used for resolving slots and values.
   * @param {string} [apiKey] - Optional OpenAI key, falls back to
   *  `process.env.OPENAI_API_KEY`.
   */
  constructor(mappingTerms, dhSchema, apiKey = process.env.OPENAI_API_KEY) {
    const parsedMappingTerms = MappingTermsSchema.parse(mappingTerms);
    const slotDescriptions = parseSlotDescriptions(dhSchema);
    const permissibleVals = parsePermissibleVals(dhSchema);

    /**
     * @type {Types.MappingTerms}
     * @public
     */
    this.mappingTerms = parsedMappingTerms;

    /**
     * Description for the slot referenced by {@link this.mappingTerms}.
     * @type {Types.DHSlotDescription}
     */
    this.slotDescription = slotDescriptions[parsedMappingTerms.slot];

    /**
     * Permissible values for the resolved slot.
     * Derived from {@link Types.PermissibleVals}.
     * @type {string[]}
     */
    this.slotPermissibleVals = permissibleVals[parsedMappingTerms.slot];

    if (!this.slotPermissibleVals) {
      throw new Error(
        `Slot "${this.mappingTerms.slot}" does not have an any_of pointing ` +
          'to enums in schema'
      );
    }

    /**
     * [MappingRequest]{@link Types.MappingRequest} object corresponding to
     * `this.mappingTerms`.
     * @type {Types.MappingRequest}
     */
    this.mappingRequest = MappingRequestSchema.parse({
      fieldName: parsedMappingTerms.slot,
      fieldDescription: this.slotDescription,
      inputTerms: Object.values(parsedMappingTerms.terms).flat(),
      targetTerms: this.slotPermissibleVals,
    });

    /**
     * Configured OpenAI client.
     * @type {OpenAI}
     * @public
     */
    this.client = createOpenAIClient(apiKey);
  }

  /**
   * Call inherited [normalizedExactMap]{@link normalizedExactMapFn}, and
   * produce a [MappingTermsResults]{@link Types.MappingTermsResults} object.
   * @returns {Types.MappingTermsResults} `MappingTermsResults` output.
   */
  normalizedExactMap = () =>
    mappingTermsResultsFromMappingResult(
      this.mappingTerms,
      normalizedExactMapFn(this.mappingRequest)
    );

  /**
   * Call inherited [fuzzyMap]{@link fuzzyMapFn}, and produce a
   * [MappingTermsResults]{@link Types.MappingTermsResults} object.
   * @param {number} [topN] See {@link fuzzyMapFn} `topN` parameter.
   * @returns {Types.MappingTermsResults} `MappingTermsResults` output`.
   */
  fuzzyMap = (topN = 5) =>
    mappingTermsResultsFromMappingResult(
      this.mappingTerms,
      fuzzyMapFn(this.mappingRequest, topN)
    );

  /**
   * Call inherited
   * [embeddingCosineSimilarities]{@link embeddingCosineSimilaritiesFn}, and
   * produce a [MappingTermsResults]{@link Types.MappingTermsResults} object.
   * @param {options} [options]
   * See [embeddingCosineSimilaritiesFn]{@link embeddingCosineSimilaritiesFn}
   * `options` parameter.
   * @returns {Promise<Types.MappingTermsResults>}
   * `MappingTermsResults` output.
   */
  embeddingCosineSimilarities = async ({
    topN = 5,
    groupMargin = 0.1,
    minSimilarity = 0.5,
    contextWeight = 0.2,
  } = {}) => {
    const mappingResult = await embeddingCosineSimilaritiesFn(
      this.mappingRequest,
      this.client,
      { topN, groupMargin, minSimilarity, contextWeight }
    );
    return mappingTermsResultsFromMappingResult(
      this.mappingTerms,
      mappingResult
    );
  };

  /**
   * Call inherited [llmMap]{@link llmMapFn}, and produce a
   * [MappingTermsResults]{@link Types.MappingTermsResults} object.
   * @param {options} [options]
   * See [llmMap]{@link llmMapFn} `options` parameter.
   * @returns {Promise<Types.MappingTermsResults>}
   * `MappingTermsResults` output.
   */
  llmMap = async ({
    topN = 5,
    batchSize = 50,
    samplesPerBatch = 3,
    concurrency = 15,
  } = {}) => {
    const mappingResult = await llmMapFn(this.mappingRequest, this.client, {
      topN,
      batchSize,
      samplesPerBatch,
      concurrency,
    });
    return mappingTermsResultsFromMappingResult(
      this.mappingTerms,
      mappingResult
    );
  };

  /**
   * Call inherited [embedLlmMap]{@link embedLlmMapFn}, and produce a
   * [MappingTermsResults]{@link Types.MappingTermsResults} object.
   * @param {options} [options]
   * See [embedLlmMap]{@link embedLlmMapFn} `options` parameter.
   * @returns {Promise<Types.MappingTermsResults>}
   * `MappingTermsResults` output.
   */
  embedLlmMap = async ({
    topN = 10,
    topK = 10,
    minSimilarity = 0.5,
    contextWeight = 0.2,
    confidenceGroupMargin = 0.1,
    batchSize = 50,
    samplesPerBatch = 3,
    concurrency = 15,
  } = {}) => {
    const mappingResult = await embedLlmMapFn(
      this.mappingRequest,
      this.client,
      {
        topN,
        topK,
        minSimilarity,
        contextWeight,
        confidenceGroupMargin,
        batchSize,
        samplesPerBatch,
        concurrency,
      }
    );
    return mappingTermsResultsFromMappingResult(
      this.mappingTerms,
      mappingResult
    );
  };
}
