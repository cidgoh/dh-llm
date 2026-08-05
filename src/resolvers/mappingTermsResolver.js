import { OpenAI } from 'openai';
import MappingTermsSchema from '../schemas/mappingTermsSchema.zod';
import Types from '../types';
import createOpenAIClient from '../lib/openaiClient';
import embeddingCosineSimilaritiesFn from '../mappings/mappingTerms/embeddingsCosineSimilarities';
import embedLlmMapFn from '../mappings/mappingTerms/embedLlmMap';
import fuzzyMapFn from '../mappings/singleInputTerm/fuzzyMapping';
import llmMapFn from '../mappings/mappingTerms/llmMapping';
import mapBatch from '../mappings/mappingTerms/mapBatch';
import normalizedExactMapFn from '../mappings/singleInputTerm/normalizedExactMapping';
import parsePermissibleVals from '../parsers/permissibleValsParser';
import parseSlotDescriptions from '../parsers/slotDescriptionsParser';

/**
 * Resolves {@link Types.MappingTerms} against {@link Types.DHSchema} target
 * vocabularies.
 */
export default class MappingTermsResolver {
  /**
   * Names of mapping functions available for this resolver.
   * @type {string[]}
   */
  // TODO uncomment other fns
  static mappingFns = [
    // 'normalizedExactMap',
    // 'fuzzyMap',
    // 'embeddingCosineSimilarities',
    'llmMap',
    // 'embedLlmMap',
  ];

  /**
   * Initializes a MappingTerms resolver.
   * @param {Types.MappingTerms} mappingTerms - MappingTerms to resolve.
   * @param {Types.DHSchema} dhSchema
   *   DH schema used for resolving slots and values.
   * @param {string} [apiKey] - Optional OpenAI key, falls back to
   *  `process.env.OPENAI_API_KEY`.
   */
  constructor(
    mappingTerms,
    dhSchema,
    apiKey = process.env.CLIMATE_SMART_AGRIFOOD_API_KEY
  ) {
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
     * Configured OpenAI client.
     * @type {OpenAI}
     * @public
     */
    this.client = createOpenAIClient(apiKey);
  }

  /**
   * Call inherited [normalizedExactMap]{@link normalizedExactMapFn} using
   * {@link mapBatch}. Closure provides additional variables.
   * @returns {Promise<Types.MappingTermsResults>}
   *  Normalized exact matched results.
   */
  normalizedExactMap = () =>
    mapBatch(
      (inputTerm) => [
        normalizedExactMapFn(inputTerm, this.slotPermissibleVals),
      ],
      this.mappingTerms
    );

  /**
   * Call inherited [fuzzyMap]{@link fuzzyMapFn} using {@link mapBatch}. Closure
   * provides additional variables.
   * @param {number} [topN] See {@link fuzzyMapFn} `topN` parameter.
   * @returns {Promise<Types.MappingTermsResults>} Fuzzy matched results.
   */
  fuzzyMap = (topN = 5) =>
    mapBatch(
      (inputTerm) => fuzzyMapFn(inputTerm, this.slotPermissibleVals, topN),
      this.mappingTerms
    );

  /**
   * Call inherited
   * [embeddingCosineSimilarities]{@link embeddingCosineSimilaritiesFn}. Closure
   * provides additional variables.
   * @param {number} [topN]
   *  See [embeddingCosineSimilarities]{@link embeddingCosineSimilaritiesFn}
   *  `topN` parameter.
   * @param {number} [bucketMargin]
   *  See [embeddingCosineSimilarities]{@link embeddingCosineSimilaritiesFn}
   *  `bucketMargin` parameter.
   * @param {number} minSimilarity
   *  See [embeddingCosineSimilarities]{@link embeddingCosineSimilaritiesFn}
   *  `minSimilarity` parameter.
   * @param {number} contextWeight
   *  See [embeddingCosineSimilarities]{@link embeddingCosineSimilaritiesFn}
   *  `contextWeight` parameter.
   * @returns {Promise<Types.MappingTermsResults>}
   *  Embedding cosine similarity mapped results.
   */
  embeddingCosineSimilarities = (
    topN = 5,
    bucketMargin = 0.1,
    minSimilarity = 0.5,
    contextWeight = 0.2
  ) =>
    embeddingCosineSimilaritiesFn(
      this.mappingTerms,
      this.slotPermissibleVals,
      this.slotDescription,
      this.client,
      topN,
      bucketMargin,
      minSimilarity,
      contextWeight
    );

  /**
   * Call inherited [llmMap]{@link llmMapFn}. Closure provides additional
   * variables.
   * @param {number} [topN]
   *  See [llmMap]{@link llmMapFn} `topN` parameter.
   * @returns {Promise<Types.MappingTermsResults>} Llm mapped results.
   */
  llmMap = (topN = 5) =>
    llmMapFn(
      this.mappingTerms,
      this.slotPermissibleVals,
      this.slotDescription,
      this.client,
      topN
    );

  /**
   * Call inherited [embedLlmMap]{@link embedLlmMapFn}. Closure provides
   * additional variables.
   * @param {number} [topN]
   *  See [embedLlmMap]{@link embedLlmMapFn} `topN` parameter.
   * @param {number} [topK]
   *  See [embedLlmMap]{@link embedLlmMapFn} `topK` parameter.
   * @param {number} [minSimilarity]
   *  See [embedLlmMap]{@link embedLlmMapFn} `minSimilarity` parameter.
   * @param {number} [contextWeight]
   *  See [embedLlmMap]{@link embedLlmMapFn} `contextWeight` parameter.
   * @param {number} [bucketMargin]
   *  See [embedLlmMap]{@link embedLlmMapFn} `bucketMargin` parameter.
   * @returns {Promise<Types.MappingTermsResults>} Embedding+llm mapped results.
   */
  embedLlmMap = (
    topN = 5,
    topK = 5,
    minSimilarity = 0.5,
    contextWeight = 0.2,
    bucketMargin = 0.3
  ) =>
    embedLlmMapFn(
      this.mappingTerms,
      this.slotPermissibleVals,
      this.slotDescription,
      this.client,
      topN,
      topK,
      minSimilarity,
      contextWeight,
      bucketMargin
    );
}
