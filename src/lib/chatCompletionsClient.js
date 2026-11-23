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
  apiKey = process.env.OPENAI_API_KEY,
  timeout = 60000
) => {
  if (!apiKey) {
    throw new Error(
      'OpenAI API key is missing. Set process.env.OPENAI_API_KEY or pass ' +
        'apiKey explicitly.'
    );
  }

  return new OpenAI({ apiKey, timeout });
};

export default createOpenAIClient;
