import { OpenAI } from 'openai';
import embedMap from '../src/mappings/embedMap.js';
import embedLlmMap from '../src/mappings/embedLlmMap.js';
import llmMap from '../src/mappings/llmMap.js';

const anthropic = {
  name: 'Anthropic',
  baseURL: 'https://api.anthropic.com/v1',
  apiKey: process.env.ANTHROPIC_API_KEY,
  model: process.env.ANTHROPIC_CHAT_MODEL,
};
const cidgoh = {
  name: 'CIDGOH AI',
  baseURL: 'https://ai.cidgoh.ca/api',
  apiKey: process.env.CIDGOH_API_KEY,
  model: process.env.CIDGOH_CHAT_MODEL,
};
const climate = {
  name: 'Climate Smart Agrifood',
  baseURL: 'https://ai.climatesmartagrifood.ca/api',
  apiKey: process.env.CLIMATE_API_KEY,
  model: process.env.CLIMATE_CHAT_MODEL,
};
const voyage = {
  name: 'Voyage',
  baseURL: 'https://ai.mongodb.com/v1',
  apiKey: process.env.VOYAGE_API_KEY,
  model: process.env.VOYAGE_EMBEDDING_MODEL,
};

const chatProviders = [anthropic, climate, cidgoh];
const embeddingProviders = [voyage];
const hybridProviders = [
  {
    chat: anthropic,
    embedding: voyage,
  },
];

/**
 * Determines whether a provider has all required configuration values.
 * @param {object} provider
 * Provider configuration.
 * @returns {boolean}
 * Whether the provider is configured.
 */
const hasProviderConfig = (provider) =>
  Boolean(provider.baseURL && provider.apiKey && provider.model);

/**
 * Creates an OpenAI-compatible client for a configured provider.
 * @param {object} provider
 * Provider configuration.
 * @returns {OpenAI}
 * OpenAI-compatible client.
 */
const createClient = (provider) =>
  new OpenAI({
    baseURL: provider.baseURL,
    apiKey: provider.apiKey,
    timeout: 60000,
    maxRetries: 0,
  });

/**
 * Logs provider configuration without exposing credentials.
 * @param {object} provider
 * Provider configuration.
 */
const logProvider = (provider) => {
  /* eslint-disable no-console */
  console.log('Provider:', provider.name);
  console.log('Base URL:', provider.baseURL);
  console.log('Model:', provider.model);
  /* eslint-enable no-console */
};

/**
 * Logs mapping results and execution time.
 * @param {object} mappingRequest
 * Mapping request used for the test.
 * @param {object} result
 * Mapping result returned by the mapping function.
 * @param {number} startTime
 * Execution start time in milliseconds.
 */
const logMappingResult = (mappingRequest, result, startTime) => {
  const elapsedTime = (performance.now() - startTime) / 1000;
  /* eslint-disable no-console */
  console.log('Input terms:', mappingRequest.inputTerms.length);
  console.log('Target terms:', mappingRequest.targetTerms.length);
  console.log(`Execution time: ${elapsedTime.toFixed(2)} seconds`);
  console.table(
    mappingRequest.inputTerms.map((input) => ({
      input,
      candidates: result[input]?.join(', ') ?? '(missing)',
    }))
  );
  /* eslint-enable no-console */
};

/**
 * Verifies that a mapping result conforms to the mapping request.
 * @param {object} mappingRequest
 * Mapping request used for the test.
 * @param {object} result
 * Mapping result returned by the mapping function.
 */
const assertMappingResult = (mappingRequest, result) => {
  expect(result).toBeDefined();
  expect(Object.keys(result).sort()).toEqual(
    [...mappingRequest.inputTerms].sort()
  );
  Object.values(result).forEach((candidates) => {
    expect(Array.isArray(candidates)).toBe(true);
    candidates.forEach((candidate) => {
      expect(mappingRequest.targetTerms).toContain(candidate);
    });
  });
};

describe('LLM provider compatibility', () => {
  const mappingRequest = {
    fieldName: 'country',
    fieldDescription: 'Country where a sample was collected.',
    inputTerms: [
      'Canada',
      'canada',
      'USA',
      'U.S.A.',
      'UK',
      'Great Britain',
      'Austrailia',
      'Deutschland',
      'South Korea',
      'Republic of Korea',
      'Congo',
      'Holland',
      'NZ',
      'Vancouver',
      'Atlantis',
      'unknown',
    ],
    targetTerms: [
      'Canada',
      'United States',
      'United Kingdom',
      'Australia',
      'Germany',
      'Republic of Korea',
      'Democratic Republic of the Congo',
      'Republic of the Congo',
      'Netherlands',
      'New Zealand',
      'Mexico',
      'France',
      'Japan',
      'China',
      'India',
      'Brazil',
      'South Africa',
    ],
  };

  describe('llmMap', () => {
    chatProviders.forEach((provider) => {
      (hasProviderConfig(provider) ? test : test.skip)(
        provider.name,
        async () => {
          const client = createClient(provider);
          logProvider(provider);
          const startTime = performance.now();
          const result = await llmMap(mappingRequest, client, provider.model);
          logMappingResult(mappingRequest, result, startTime);
          assertMappingResult(mappingRequest, result);
        },
        300000
      );
    });
  });

  describe('embedMap', () => {
    embeddingProviders.forEach((provider) => {
      (hasProviderConfig(provider) ? test : test.skip)(
        provider.name,
        async () => {
          const client = createClient(provider);
          logProvider(provider);
          const startTime = performance.now();
          const result = await embedMap(mappingRequest, client, provider.model);
          logMappingResult(mappingRequest, result, startTime);
          assertMappingResult(mappingRequest, result);
        },
        300000
      );
    });
  });

  describe('embedLlmMap', () => {
    hybridProviders.forEach(({ chat, embedding }) => {
      const hasConfig = hasProviderConfig(chat) && hasProviderConfig(embedding);
      (hasConfig ? test : test.skip)(
        `${chat.name} + ${embedding.name}`,
        async () => {
          const chatClient = createClient(chat);
          const embeddingClient = createClient(embedding);
          const client = {
            chat: chatClient.chat,
            embeddings: embeddingClient.embeddings,
          };
          logProvider(chat);
          logProvider(embedding);
          const startTime = performance.now();
          const result = await embedLlmMap(
            mappingRequest,
            client,
            embedding.model,
            chat.model
          );
          logMappingResult(mappingRequest, result, startTime);
          assertMappingResult(mappingRequest, result);
        },
        300000
      );
    });
  });
});
