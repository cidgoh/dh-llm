import z from 'zod';
import { OpenAI } from 'openai';
import similarity from 'compute-cosine-similarity';
import Types from '../../types';
// eslint-disable-next-line max-len
import MappingTermsResultsSchema from '../../schemas/mappingTermsResultsSchema.zod';
import createOpenAIClient from '../../lib/openaiClient';
import preprocessStr from '../../utils/preprocessing';

/**
 * Generates vector embeddings for terms using the OpenAI embeddings API.
 *
 * This function safely handles empty or whitespace-only terms by skipping them
 * during API calls and inserting zero-vector placeholders in their original
 * positions so that the returned array of embeddings always aligns with the
 * input `terms` array.
 *
 * Embeddings are processed in batches to optimize API throughput. The
 * embedding dimensionality is inferred from the first successful API response,
 * with a default fallback (1536 dimensions for `text-embedding-3-small`).
 * @async
 * @param {string[]} terms - Array of text strings to embed. Empty strings are
 * skipped, but preserved in output alignment with zero-vector placeholders.
 * @param {OpenAI} client - A configured OpenAI client instance.
 * @param {number} [batchSize] - Number of terms to send in each batch request.
 * @returns {Promise<number[][]>}
 *  A promise that resolves to a 2D array of embeddings, where each element
 *  corresponds positionally to an input term. Empty or invalid terms are
 *  represented by zero vectors of the appropriate length.
 */
const embedTerms = async (terms, client, batchSize = 100) => {
  const allEmbeddings = new Array(terms.length).fill(null);
  // OpenAI text-embedding-3-large
  const defaultEmbeddingLength = 1536;

  const nonEmptyTermStrIndices = terms
    .map((t, i) => (t && t.trim().length > 0 ? i : null))
    .filter((i) => i !== null);

  if (nonEmptyTermStrIndices.length < terms.length) {
    // eslint-disable-next-line no-console
    console.warn(
      '[embedTerms] Skipped ' +
        `${terms.length - nonEmptyTermStrIndices.length} empty terms.`
    );
  }

  if (nonEmptyTermStrIndices.length === 0) {
    return allEmbeddings.map(() => Array(defaultEmbeddingLength).fill(0));
  }

  const nonEmptyStrTerms = nonEmptyTermStrIndices.map((i) => terms[i]);

  /* eslint-disable no-await-in-loop */
  for (let i = 0; i < nonEmptyStrTerms.length; i += batchSize) {
    const batch = nonEmptyStrTerms.slice(i, i + batchSize);

    // eslint-disable-next-line no-console
    console.log(
      `[embedTerms] Embedding batch ${i / batchSize + 1} of ` +
        `${Math.ceil(nonEmptyStrTerms.length / batchSize)} ` +
        `(size ${batch.length})`
    );

    const response = await client.embeddings.create({
      model: 'text-embedding-3-small',
      input: batch,
    });

    const embeddings = response.data.map((d) => d.embedding);

    // Place embedding in correct location
    for (let j = 0; j < embeddings.length; j += 1) {
      const originalIndex = nonEmptyTermStrIndices[i + j];
      allEmbeddings[originalIndex] = embeddings[j];
    }
  }

  // May be different from default; use first created embedding len if possible
  const embeddingLen =
    allEmbeddings.find((e) => e !== null)?.length || defaultEmbeddingLength;
  return allEmbeddings.map((e) => e ?? Array(embeddingLen).fill(0));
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
 * // TODO possibly remove
 */
const getTopMatches = (similarities, topN) =>
  similarities
    .sort((a, b) => b.score - a.score || a.value.localeCompare(b.value))
    .slice(0, topN)
    .map(({ value }) => value);

/**
 * Groups similarity scores into buckets based on a given tolerance and returns
 * the top N values in descending order of similarity. Items within the same
 * bucket are sorted lexicographically by their value.
 *
 * This function is useful when you want to treat values with very similar
 * scores as equivalent and ensure deterministic ordering within those groups.
 * @param {{value: string, score: number}[]} similarities - Array of objects
 *  containing values and their similarity scores. Typically the output of
 *  {@link computeSimilarities}.
 * @param {number} tolerance - Maximum allowed difference between scores for
 *  values to be considered in the same bucket.
 * @param {number} topN - Maximum number of top results to return.
 * @returns {string[]} Array of values corresponding to the top N results,
 *  bucketed by tolerance and sorted lexicographically within buckets.
 */
function bucketizeSimilarities(similarities, tolerance, topN) {
  // Sort descending by score first
  const sorted = [...similarities].sort((a, b) => b.score - a.score);

  let prevScore = null;
  const buckets = [];

  sorted.forEach((item) => {
    if (prevScore === null || Math.abs(prevScore - item.score) <= tolerance) {
      // add to current bucket
      if (buckets.length === 0) buckets.push([]);
      buckets[buckets.length - 1].push(item);
    } else {
      // start new bucket
      buckets.push([item]);
    }
    prevScore = item.score;
  });

  // Deterministic sort within each bucket and flatten
  return buckets
    .map((bucket) => bucket.sort((a, b) => a.value.localeCompare(b.value)))
    .flat()
    .slice(0, topN)
    .map(({ value }) => value);
}

/**
 *  Maps a set of terms to their most similar values from a list of permissible
 *  values using OpenAI embeddings and cosine similarity.
 *
 *  For each category in `mappingTerms`, each term is embedded and compared to
 *  the embeddings of the `slotPermissibleVals`. The top N most similar values
 *  are returned for each term, with values grouped by similarity using the
 *  `tolerance` parameter. Items within the same similarity bucket are sorted
 *  lexicographically.
 *
 *  If no matches are found for a term, the original term is returned.
 *
 *  If an error occurs while computing similarities for a term, the error is
 *  captured in the result object for that term.
 * @param {Types.MappingTerms} mappingTerms - MappingTerms with terms to map.
 * @param {string[]} slotPermissibleVals - A list of valid target strings to
 *  compare the input terms against. Each term will be mapped to the closest
 *  matches in this list. See {@link MappingTermsResolver#slotPermissibleVals}.
 * @param {OpenAI} client - Configured OpenAI client. See
 *  {@link createOpenAIClient}.
 * @param {number} [topN] - Maximum number of top similar values to return
 *  for each term.
 * @param {number} tolerance - Maximum allowed difference between scores
 *  for values to be considered in the same similarity bucket.
 * @returns {Types.MappingTermsResults} Mapping results validated against the
 *  schema.
 * @throws {z.ZodError} Throws if the final results do not conform to the
 *  `MappingTermsResultsSchema`.
 */
const embeddingCosineSimilarities = async (
  mappingTerms,
  slotPermissibleVals,
  client,
  topN = 3,
  tolerance = 0.1
) => {
  const normalizedSlotPermissibleVals = slotPermissibleVals.map(preprocessStr);
  const slotPermissibleValsEmbeddings = await embedTerms(
    normalizedSlotPermissibleVals,
    client
  );

  const results = await Promise.all(
    Object.keys(mappingTerms.terms)
      .sort()
      .map(async (category) => {
        const terms = mappingTerms.terms[category];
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

            // TODO remove
            // const topMatches = getTopMatches(similarities, topN);
            // TODO new branch to test
            const topMatches = bucketizeSimilarities(
              similarities,
              tolerance,
              topN
            );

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

export {
  embedTerms,
  computeSimilarities,
  bucketizeSimilarities,
  // TODO remove
  getTopMatches,
};

export default embeddingCosineSimilarities;
