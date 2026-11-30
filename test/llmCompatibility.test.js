import { OpenAI } from 'openai';
import llmMap from '../src/mappings/llmMap.js';

['LLM_BASE_URL', 'LLM_API_KEY', 'LLM_CHAT_MODEL'].forEach((name) => {
  if (!process.env[name]) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
});

describe('LLM provider compatibility', () => {
  const client = new OpenAI({
    baseURL: process.env.LLM_BASE_URL,
    apiKey: process.env.LLM_API_KEY,
    timeout: 60000,
    maxRetries: 0,
  });

  const chatModel = process.env.LLM_CHAT_MODEL;

  test('llmMap', async () => {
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
    /* eslint-disable no-console */
    console.log('LLM compatibility test');
    console.log('Base URL:', process.env.LLM_BASE_URL);
    console.log('Model:', chatModel);
    console.log('Input terms:', mappingRequest.inputTerms.length);
    console.log('Target terms:', mappingRequest.targetTerms.length);
    const startTime = performance.now();
    const result = await llmMap(mappingRequest, client, chatModel);
    const elapsedTime = (performance.now() - startTime) / 1000;
    console.log(`Execution time: ${elapsedTime.toFixed(2)} seconds`);
    console.table(
      mappingRequest.inputTerms.map((input) => ({
        input,
        candidates: result[input]?.join(', ') ?? '(missing)',
      }))
    );
    /* eslint-enable no-console */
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
  }, 300000);
});
