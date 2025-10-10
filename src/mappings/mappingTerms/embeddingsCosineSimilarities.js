import z from 'zod';
import { OpenAI } from 'openai';
import similarity from 'compute-cosine-similarity';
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
 * Computes cosine similarity scores between a given term embedding and a list
 * of permissible value embeddings.
 * @param {number[]} termEmbedding - Embedding vector of the term to compare.
 * @param {string[]} slotPermissibleVals - The list of permissible string values
 *  corresponding to each embedding in `slotPermissibleValsEmbeddings`. See
 *  {@link MappingTermsResolver#slotPermissibleVals}.
 * @param {number[][]} slotPermissibleValsEmbeddings - A list of embedding
 *  vectors, one per permissible value.
 * @returns {{value: string, score: number}[]} An array of objects containing
 *  each permissible value and its cosine similarity score to the input term
 *  embedding.
 */
const computeSimilarities = (
  termEmbedding,
  slotPermissibleVals,
  slotPermissibleValsEmbeddings
) =>
  slotPermissibleValsEmbeddings.map((embedding, j) => ({
    value: slotPermissibleVals[j],
    score: similarity(termEmbedding, embedding),
  }));

/**
 * Returns the top N values based on their similarity scores.
 * @param {{value: string, score: number}[]} similarities - Array of objects
 *  containing values and their similarity scores. See
 *  {@link computeSimilarities} return value.
 * @param {number} topN - Number of top results to return.
 * @returns {string[]} Array of values corresponding to the N highest scores.
 */
const getTopMatches = (similarities, topN) =>
  similarities
    .sort((a, b) => b.score - a.score)
    .slice(0, topN)
    .map(({ value }) => value);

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

export { embedTerms, computeSimilarities, getTopMatches };

export default embeddingCosineSimilarities;
