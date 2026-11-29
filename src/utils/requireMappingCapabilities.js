import Types from '../types.js';

/**
 * Ensures a {@link Types.LlmClient LlmClient} and
 * {@link Types.ClientModels ClientModels} pair support the specified API
 * capabilities.
 * @param {Types.LlmClient} client
 * `LlmClient` input.
 * @param {Types.ClientModels} clientModels
 * `ClientModels` input.
 * @param {('chat'|'embeddings')[]} capabilities
 * Specified API capabilities.
 * @throws {TypeError}
 * If `client` and `clientModels` do not support a required capability.
 */
const requireMappingCapabilities = (client, clientModels, capabilities) => {
  capabilities.forEach((capability) => {
    if (!client[capability]) {
      throw new TypeError(`Client does not support ${capability}.`);
    }

    const modelKey = capability === 'embeddings' ? 'embedding' : 'chat';
    if (!clientModels[modelKey]) {
      throw new TypeError(`No ${modelKey} model configured.`);
    }
  });
};

export default requireMappingCapabilities;
