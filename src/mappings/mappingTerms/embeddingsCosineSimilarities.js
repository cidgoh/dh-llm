import z from 'zod';
import { OpenAI } from 'openai';
import similarity from 'compute-cosine-similarity';
import Types from '../../types';
// eslint-disable-next-line max-len
import MappingTermsResultsSchema from '../../schemas/mappingTermsResultsSchema.zod';
import createOpenAIClient from '../../lib/openaiClient';
import preprocessStr from '../../utils/preprocessing';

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
 *  Maps a set of terms to their most similar values from a list of permissible
 *  values using OpenAI embeddings and cosine similarity.
 *  For each category in `mappingTerms`, each term is embedded and compared to
 *  the embeddings of the `slotPermissibleVals`. The top N most similar values
 *  are returned for each term. If no matches are found, the original term is
 *  returned. If an error occurs while computing similarities for a term, the
 *  error is captured in the result object for that term.
 * @param {Types.MappingTerms} mappingTerms - MappingTerms with terms to map.
 * @param {string[]} slotPermissibleVals - A list of valid target strings to
 *  compare the input terms against. Each term will be mapped to the closest
 *  matches in this list. See {@link MappingTermsResolver#slotPermissibleVals}.
 * @param {number} [topN] - The maximum number of top similar values to return
 *  for each term.
 * @param {string} [apiKey] - Optional key, falls back to
 *  `process.env.OPENAI_API_KEY`.
 * @returns {Types.MappingTermsResults} Mapping results validated against the
 *  schema.
 * @throws {z.ZodError} Throws if the final results do not conform to the
 *  `MappingTermsResultsSchema`.
 */
const embeddingCosineSimilarities = async (
  mappingTerms,
  slotPermissibleVals,
  topN = 3,
  apiKey = process.env.OPENAI_API_KEY
) => {
  const client = createOpenAIClient(apiKey);

  const normalizedSlotPermissibleVals = slotPermissibleVals.map(preprocessStr);
  const slotPermissibleValsEmbeddings = await embedTerms(
    normalizedSlotPermissibleVals,
    client
  );

  const results = await Promise.all(
    Object.entries(mappingTerms.terms).map(async ([category, terms]) => {
      const normalizedTerms = terms.map(preprocessStr);
      const termEmbeddings = await embedTerms(normalizedTerms, client);

      const categoryResults = terms.map((term, i) => {
        // TODO similar try/catch to mapBatch. Abstract if done a third time.
        try {
          const similarities = computeSimilarities(
            termEmbeddings[i],
            slotPermissibleVals,
            slotPermissibleValsEmbeddings
          );

          const topMatches = getTopMatches(similarities, topN);

          const output = topMatches.length > 0 ? topMatches : [term];

          return {
            input: term,
            output,
            transformed: topMatches[0] !== term,
          };
        } catch (err) {
          return {
            input: term,
            output: [term],
            transformed: false,
            error: err instanceof Error ? err.message : String(err),
          };
        }
      });

      return { category, results: categoryResults };
    })
  );

  return MappingTermsResultsSchema.parse(results);
};

export { embedTerms, computeSimilarities, getTopMatches };

export default embeddingCosineSimilarities;
