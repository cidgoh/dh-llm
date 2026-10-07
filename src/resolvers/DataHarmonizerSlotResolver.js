import { OpenAI } from 'openai';
import z from 'zod';
import MappingRequestSchema from '../schemas/mappingRequestSchema.zod.js';
import Types from '../types.js';
import embedLlmMapFn from '../mappings/embedLlmMap.js';
import llmMapFn from '../mappings/llmMap.js';
import parsePermissibleVals from '../parsers/permissibleValsParser.js';
import parseSlotDescriptions from '../parsers/slotDescriptionsParser.js';
import DHSchemaSchema from '../schemas/dhSchemaSchema.zod.js';
import MappingResultSchema from '../schemas/mappingResultSchema.zod.js';
import OpenAIClientSchema from '../schemas/openAIClientSchema.zod.js';

/**
 * Resolves input values for a {@link Types.DHSlot DHSlot} against the
 * permissible values defined for that slot.
 */
export default class DataHarmonizerSlotResolver {
  /**
   * Initializes a DataHarmonizerSlotResolver.
   * @param {Types.DHSchema} dhSchema
   * {@link Types.DHSchema DHSchema} input.
   * @param {string} slotName
   * Name of {@link Types.DHSlot DHSlot} from `dhSchema`.
   * @param {unknown[]} inputVals
   * Input values to resolve against the permissible values defined for the
   * {@link Types.DHSlot DHSlot} referenced by `slotName`. Non-string values are
   * ignored.
   * @param {OpenAI} client - Configured OpenAI client.
   */
  constructor(dhSchema, slotName, inputVals, client) {
    const parsedDhSchema = DHSchemaSchema.parse(dhSchema);
    const parsedSlotName = z.string().parse(slotName);

    const slotDescription =
      parseSlotDescriptions(parsedDhSchema)[parsedSlotName];
    const slotPermissibleVals =
      parsePermissibleVals(parsedDhSchema)[parsedSlotName];

    if (!slotPermissibleVals) {
      throw new Error(
        `Slot "${parsedSlotName}" does not have an any_of pointing to enums ` +
          'in schema'
      );
    }

    const parsedInputVals = z.array(z.unknown()).parse(inputVals);
    const slotPermissibleValsSet = new Set(slotPermissibleVals);
    const processedInputVals = [
      // Deduplicate
      ...new Set(
        parsedInputVals.filter(
          (inputVal) =>
            // Filter out non-strings
            typeof inputVal === 'string' &&
            // Filter out empty strings
            inputVal !== '' &&
            // Filter out input vals that exact match slot permissible vals
            !slotPermissibleValsSet.has(inputVal)
        )
      ),
    ];

    /**
     * [MappingRequest]{@link Types.MappingRequest} object corresponding to
     * class parameters.
     * @type {Types.MappingRequest}
     */
    this.mappingRequest = MappingRequestSchema.parse({
      fieldName: parsedSlotName,
      fieldDescription: slotDescription,
      inputTerms: processedInputVals,
      targetTerms: slotPermissibleVals,
    });

    OpenAIClientSchema.parse(client);
    /**
     * Configured OpenAI client.
     * @type {OpenAI}
     * @public
     */
    this.client = client;
  }

  /**
   * Call inherited [llmMap]{@link llmMapFn}, and produce a
   * {@link Types.MappingResult MappingResult} object.
   * @param {options} [options]
   * See [llmMap]{@link llmMapFn} `options` parameter.
   * @returns {Promise<Types.MappingResult>}
   * `MappingResult` output.
   */
  llmMap = async (options = {}) =>
    MappingResultSchema.parse(
      await llmMapFn(this.mappingRequest, this.client, options)
    );

  /**
   * Call inherited [embedLlmMap]{@link embedLlmMapFn}, and produce a
   * {@link Types.MappingResult MappingResult} object.
   * @param {options} [options]
   * See [embedLlmMap]{@link embedLlmMapFn} `options` parameter.
   * @returns {Promise<Types.MappingResult>}
   * `MappingResult` output.
   */
  embedLlmMap = async (options = {}) =>
    MappingResultSchema.parse(
      await embedLlmMapFn(this.mappingRequest, this.client, options)
    );
}
