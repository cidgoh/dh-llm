import Types from '../types.js';

/**
 * Ensures a {@link Types.LlmClient LlmClient} supports the specified API
 * capabilities.
 * @param {Types.LlmClient} client
 * `LlmClient` input.
 * @param {('chat'|'embeddings')[]} capabilities
 * Specified API capabilities.
 * @throws {TypeError}
 * If the client does not support a required capability.
 */
const requireClientCapabilities = (client, capabilities) => {
  capabilities.forEach((capability) => {
    if (!client[capability]) {
      throw new TypeError(`Client does not support ${capability}.`);
    }
  });
};

export default requireClientCapabilities;
