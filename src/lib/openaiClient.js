import { OpenAI } from 'openai';

/**
 * Create a configured OpenAI client.
 * @param {string} [apiKey] - Optional key, falls back to
 *  `process.env.OPENAI_API_KEY`.
 * @param {number} [timeout] - Optional key, falls back to one minute.
 * @returns {OpenAI} Configured OpenAI client.
 * @throws {Error} Throws if OpenAI API key is missing.
 */
const createOpenAIClient = (
  apiKey = process.env.CLIMATE_SMART_AGRIFOOD_API_KEY,
  timeout = 60000
) => {
  if (!apiKey) {
    throw new Error(
      'OpenAI API key is missing. Set process.env.OPENAI_API_KEY or pass ' +
        'apiKey explicitly.'
    );
  }

  // TODO should not be hardcoded
  const baseURL = 'https://ai.climatesmartagrifood.ca/api';
  return new OpenAI({ baseURL, apiKey, timeout });
};

export default createOpenAIClient;
