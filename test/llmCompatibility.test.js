import { OpenAI } from 'openai';
import embedMap from '../src/mappings/embedMap.js';
import embedLlmMap from '../src/mappings/embedLlmMap.js';
import llmMap from '../src/mappings/llmMap.js';

const hasChatConfig = ['LLM_BASE_URL', 'LLM_API_KEY', 'LLM_CHAT_MODEL'].every(
  (name) => Boolean(process.env[name])
);

const hasEmbeddingConfig = [
  'EMBEDDING_BASE_URL',
  'EMBEDDING_API_KEY',
  'EMBEDDING_MODEL',
].every((name) => Boolean(process.env[name]));

// TODO extract following fns somewhere else?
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
  const embeddingClient = hasEmbeddingConfig
    ? new OpenAI({
        baseURL: process.env.EMBEDDING_BASE_URL,
        apiKey: process.env.EMBEDDING_API_KEY,
        timeout: 60000,
        maxRetries: 0,
      })
    : undefined;
  const embeddingModel = process.env.EMBEDDING_MODEL;
  const chatClient = hasChatConfig
    ? new OpenAI({
        baseURL: process.env.LLM_BASE_URL,
        apiKey: process.env.LLM_API_KEY,
        timeout: 60000,
        maxRetries: 0,
      })
    : undefined;
  const chatModel = process.env.LLM_CHAT_MODEL;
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

  (hasChatConfig ? test : test.skip)(
    'llmMap',
    async () => {
      /* eslint-disable no-console */
      console.log('LLM compatibility test');
      console.log('Base URL:', process.env.LLM_BASE_URL);
      console.log('Model:', chatModel);
      /* eslint-enable no-console */
      const startTime = performance.now();
      const result = await llmMap(mappingRequest, chatClient, chatModel);
      logMappingResult(mappingRequest, result, startTime);
      assertMappingResult(mappingRequest, result);
    },
    300000
  );

  (hasEmbeddingConfig ? test : test.skip)(
    'embedMap',
    async () => {
      /* eslint-disable no-console */
      console.log('Embeddings compatibility test');
      console.log('Base URL:', process.env.EMBEDDING_BASE_URL);
      console.log('Model:', embeddingModel);
      /* eslint-enable no-console */
      const startTime = performance.now();
      const result = await embedMap(
        mappingRequest,
        embeddingClient,
        embeddingModel
      );
      logMappingResult(mappingRequest, result, startTime);
      assertMappingResult(mappingRequest, result);
    },
    300000
  );

  (hasChatConfig && hasEmbeddingConfig ? test : test.skip)(
    'embedLlmMap',
    async () => {
      const client = {
        chat: chatClient.chat,
        embeddings: embeddingClient.embeddings,
      };
      /* eslint-disable no-console */
      console.log('Hybrid mapping compatibility test');
      console.log('Chat base URL:', process.env.LLM_BASE_URL);
      console.log('Chat model:', chatModel);
      console.log('Embedding base URL:', process.env.EMBEDDING_BASE_URL);
      console.log('Embedding model:', embeddingModel);
      /* eslint-enable no-console */
      const startTime = performance.now();
      const result = await embedLlmMap(
        mappingRequest,
        client,
        embeddingModel,
        chatModel
      );
      logMappingResult(mappingRequest, result, startTime);
      assertMappingResult(mappingRequest, result);
    },
    300000
  );
});
