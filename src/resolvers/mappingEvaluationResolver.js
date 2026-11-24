import ClientModelsSchema from '../schemas/clientModelsSchema.zod.js';
import LlmClientSchema from '../schemas/llmClientSchema.zod.js';
import MappingRequestSchema from '../schemas/mappingRequestSchema.zod.js';
import MappingEvaluationSchema from '../schemas/mappingEvaluationSchema.zod.js';
import Types from '../types.js';
import embedMapFn from '../mappings/embedMap.js';
import embedLlmMapFn from '../mappings/embedLlmMap.js';
import fuzzyMapFn from '../mappings/fuzzyMap.js';
import llmMapFn from '../mappings/llmMap.js';
import mappingEvaluationResultFromMappingResult from '../adapters/mappingEvaluationResultFromMappingResult.js';
import normalizedExactMapFn from '../mappings/normalizedExactMap.js';
import parsePermissibleVals from '../parsers/permissibleValsParser.js';
import parseSlotDescriptions from '../parsers/slotDescriptionsParser.js';
import requireMappingCapabilities from '../utils/requireMappingCapabilities.js';
import DHSchemaSchema from '../schemas/dhSchemaSchema.zod.js';

/**
 * Resolves {@link Types.MappingEvaluation} against {@link Types.DHSchema}
 * target vocabularies.
 */
export default class MappingEvaluationResolver {
  /**
   * Names of mapping functions available for this resolver.
   * @type {string[]}
   */
  static mappingFns = [
    'normalizedExactMap',
    'fuzzyMap',
    'embedMap',
    'llmMap',
    'embedLlmMap',
  ];

  /**
   * Initializes a MappingEvaluation resolver.
   * @param {Types.MappingEvaluation} mappingEvaluation
   * MappingEvaluation to resolve.
   * @param {Types.DHSchema} dhSchema
   * DH schema used for resolving slots and values.
   * @param {Types.LlmClient} client
   * {@link Types.LlmClient LlmClient} input.
   * @param {Types.ClientModels} clientModels
   * {@link Types.ClientModels ClientModels} input.
   */
  constructor(mappingEvaluation, dhSchema, client, clientModels) {
    LlmClientSchema.parse(client);
    // Zod schema strips nested internals
    this.client = client;

    this.clientModels = ClientModelsSchema.parse(clientModels);

    const parsedMappingEvaluation =
      MappingEvaluationSchema.parse(mappingEvaluation);
    const parsedDhSchema = DHSchemaSchema.parse(dhSchema);

    const slotDescriptions = parseSlotDescriptions(parsedDhSchema);
    const permissibleVals = parsePermissibleVals(parsedDhSchema);

    /**
     * @type {Types.MappingEvaluation}
     * @public
     */
    this.mappingEvaluation = parsedMappingEvaluation;

    const slotDescription = slotDescriptions[parsedMappingEvaluation.slot];

    const slotPermissibleVals = permissibleVals[parsedMappingEvaluation.slot];

    if (!slotPermissibleVals) {
      throw new Error(
        `Slot "${this.mappingEvaluation.slot}" does not have an any_of ` +
          'pointing to enums in schema'
      );
    }

    /**
     * [MappingRequest]{@link Types.MappingRequest} object corresponding to
     * `this.mappingEvaluation`.
     * @type {Types.MappingRequest}
     */
    this.mappingRequest = MappingRequestSchema.parse({
      fieldName: parsedMappingEvaluation.slot,
      fieldDescription: slotDescription,
      inputTerms: Object.values(parsedMappingEvaluation.terms).flat(),
      targetTerms: slotPermissibleVals,
    });
  }

  /**
   * Call inherited [normalizedExactMap]{@link normalizedExactMapFn}, and
   * produce a [MappingEvaluationResult]{@link Types.MappingEvaluationResult}
   * object.
   * @returns {Types.MappingEvaluationResult} `MappingEvaluationResult` output.
   */
  normalizedExactMap = () =>
    mappingEvaluationResultFromMappingResult(
      this.mappingEvaluation,
      normalizedExactMapFn(this.mappingRequest)
    );

  /**
   * Call inherited [fuzzyMap]{@link fuzzyMapFn}, and produce a
   * [MappingEvaluationResult]{@link Types.MappingEvaluationResult} object.
   * @param {number} [topN] See {@link fuzzyMapFn} `topN` parameter.
   * @returns {Types.MappingEvaluationResult} `MappingEvaluationResult` output`.
   */
  fuzzyMap = (topN = 5) =>
    mappingEvaluationResultFromMappingResult(
      this.mappingEvaluation,
      fuzzyMapFn(this.mappingRequest, topN)
    );

  /**
   * Call inherited
   * [embedMap]{@link embedMapFn}, and
   * produce a [MappingEvaluationResult]{@link Types.MappingEvaluationResult}
   * object.
   * @param {options} [options]
   * See [embedMapFn]{@link embedMapFn}
   * `options` parameter.
   * @returns {Promise<Types.MappingEvaluationResult>}
   * `MappingEvaluationResult` output.
   */
  embedMap = async ({
    topN = 5,
    groupMargin = 0.1,
    minSimilarity = 0.5,
    contextWeight = 0.2,
  } = {}) => {
    requireMappingCapabilities(this.client, this.clientModels, ['embeddings']);
    const mappingResult = await embedMapFn(
      this.mappingRequest,
      this.client,
      this.clientModels.embedding,
      {
        topN,
        groupMargin,
        minSimilarity,
        contextWeight,
      }
    );
    return mappingEvaluationResultFromMappingResult(
      this.mappingEvaluation,
      mappingResult
    );
  };

  /**
   * Call inherited [llmMap]{@link llmMapFn}, and produce a
   * [MappingEvaluationResult]{@link Types.MappingEvaluationResult} object.
   * @param {options} [options]
   * See [llmMap]{@link llmMapFn} `options` parameter.
   * @returns {Promise<Types.MappingEvaluationResult>}
   * `MappingEvaluationResult` output.
   */
  llmMap = async ({
    topN = 5,
    batchSize = 50,
    samplesPerBatch = 3,
    concurrency = 15,
  } = {}) => {
    requireMappingCapabilities(this.client, this.clientModels, ['chat']);
    const mappingResult = await llmMapFn(
      this.mappingRequest,
      this.client,
      this.clientModels.chat,
      {
        topN,
        batchSize,
        samplesPerBatch,
        concurrency,
      }
    );
    return mappingEvaluationResultFromMappingResult(
      this.mappingEvaluation,
      mappingResult
    );
  };

  /**
   * Call inherited [embedLlmMap]{@link embedLlmMapFn}, and produce a
   * [MappingEvaluationResult]{@link Types.MappingEvaluationResult} object.
   * @param {options} [options]
   * See [embedLlmMap]{@link embedLlmMapFn} `options` parameter.
   * @returns {Promise<Types.MappingEvaluationResult>}
   * `MappingEvaluationResult` output.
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
    requireMappingCapabilities(this.client, this.clientModels, [
      'chat',
      'embeddings',
    ]);
    const mappingResult = await embedLlmMapFn(
      this.mappingRequest,
      this.client,
      this.clientModels.embedding,
      this.clientModels.chat,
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
    return mappingEvaluationResultFromMappingResult(
      this.mappingEvaluation,
      mappingResult
    );
  };
}
