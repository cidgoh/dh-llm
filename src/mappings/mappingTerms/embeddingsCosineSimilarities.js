import z from 'zod';
import { OpenAI } from 'openai';
import Types from '../../types';
// eslint-disable-next-line max-len
import MappingTermsResultsSchema from '../../schemas/mappingTermsResultsSchema.zod';
import createOpenAIClient from '../../lib/openaiClient';

/**
 * Generate embeddings for a list of terms using the OpenAI embeddings API.
 * @param {string[]} terms - The terms or text strings to embed.
 * @param {OpenAI} client - A configured OpenAI client instance.
 * @param {number} [batchSize] - The number of terms to embed in each batch.
 * @returns {Promise<number[][]>}
 * A promise that resolves to a 2D array of embeddings.
 */
const embedTerms = async (terms, client, batchSize = 100) => {
  const allEmbeddings = [];

  /* eslint-disable no-await-in-loop */
  for (let i = 0; i < terms.length; i += batchSize) {
    const batch = terms.slice(i, i + batchSize);

    const response = await client.embeddings.create({
      model: 'text-embedding-3-small',
      input: batch,
    });

    const embeddings = response.data.map((d) => d.embedding);
    allEmbeddings.push(...embeddings);
  }

  return allEmbeddings;
};

/**
 * TODO
 * @param {Types.MappingTerms} mappingTerms - TODO
 * @param {string[]} slotPermissibleVals - TODO
 * @param {number} [topN] - TODO
 * @param {string} [apiKey] - Optional key, falls back to
 *  `process.env.OPENAI_API_KEY`.
 * @returns {Types.MappingTermsResults} TODO
 * @throws {z.ZodError} Will throw error if output no valid MappingTermsResults
 */
const embeddingCosineSimilarities = (
  mappingTerms,
  slotPermissibleVals,
  // eslint-disable-next-line no-unused-vars
  topN = 3,
  apiKey = process.env.OPENAI_API_KEY
) => {
  // eslint-disable-next-line no-unused-vars
  const client = createOpenAIClient(apiKey);
  return MappingTermsResultsSchema.parse({});
};

export { embedTerms };

export default embeddingCosineSimilarities;
