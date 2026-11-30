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
      inputTerms: ['USA', 'Canada'],
      targetTerms: ['United States', 'Canada', 'Mexico'],
    };
    const result = await llmMap(mappingRequest, client, chatModel);
    expect(result).toBeDefined();
    // eslint-disable-next-line no-console
    console.log(result);
  });
});
