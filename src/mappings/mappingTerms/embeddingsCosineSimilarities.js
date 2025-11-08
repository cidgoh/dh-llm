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
 * Groups similarity scores into buckets based on a given margin and returns
 * the top N values in descending order of similarity. Items within the same
 * bucket are sorted lexicographically by their value.
 *
 * This function is useful when you want to treat values with very similar
 * scores as equivalent and ensure deterministic ordering within those groups.
 * @param {{value: string, score: number}[]} similarities - Array of objects
 *  containing values and their similarity scores. Typically the output of
 *  {@link computeSimilarities}.
 * @param {number} margin - Maximum allowed difference between scores for
 *  values to be considered in the same bucket.
 * @param {number} topN - Maximum number of top results to return.
 * @returns {string[]} Array of values corresponding to the top N results,
 *  bucketed by margin and sorted lexicographically within buckets.
 */
function bucketizeSimilarities(similarities, margin, topN) {
  // Sort descending by score first
  const sorted = [...similarities].sort((a, b) => b.score - a.score);

  let prevScore = null;
  const buckets = [];

  sorted.forEach((item) => {
    if (prevScore === null || Math.abs(prevScore - item.score) <= margin) {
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
 * Maps a set of terms to their most similar values from a list of permissible
 * values using OpenAI embeddings and cosine similarity.
 *
 * For each category in `mappingTerms`, each term is embedded and compared to
 * the embeddings of the `slotPermissibleVals`. The top N most similar values
 * are returned for each term, with values grouped by similarity using the
 * `bucketMargin` parameter. Items within the same similarity bucket are sorted
 * lexicographically.
 *
 * Terms with similarity scores below `minSimilarity` are filtered out. If no
 * matches meet this minimum threshold for a term, the original term is
 * returned.
 *
 * If an error occurs while computing similarities for a term, the error is
 * captured in the result object for that term.
 * @param {Types.MappingTerms} mappingTerms - MappingTerms with terms to map.
 * @param {string[]} slotPermissibleVals - A list of valid target strings to
 *  compare the input terms against. Each term will be mapped to the closest
 *  matches in this list. See {@link MappingTermsResolver#slotPermissibleVals}.
 * @param {string} slotDescription - A human-readable description of the slot or
 *  column corresponding to `slotPermissibleVals`. This text provides additional
 *  context to the embedding model, helping it disambiguate terms when computing
 *  cosine similarity. Typically, this is the same description used in the
 *  DHSchema for the slot. See {@link MappingTermsResolver#slotDescription}.
 * @param {OpenAI} client - Configured OpenAI client. See
 *  {@link createOpenAIClient}.
 * @param {number} [topN] - Maximum number of top similar values to return
 *  for each term.
 * @param {number} [bucketMargin] - Maximum allowed difference between scores
 *  for values to be considered in the same similarity bucket.
 * @param {number} [minSimilarity] - Minimum similarity score required for a
 *  value to be included in the output. Values below this threshold are ignored.
 * @param {number} [contextWeight] - The weight of the slot description
 *  (context) when combining it with the term embeddings. The contribution of
 *  the term is implicitly (1 - contextWeight).
 * @returns {Types.MappingTermsResults} Mapping results validated against the
 *  schema.
 * @throws {z.ZodError} Throws if the final results do not conform to the
 *  `MappingTermsResultsSchema`.
 */
const embeddingCosineSimilarities = async (
  mappingTerms,
  slotPermissibleVals,
  slotDescription,
  client,
  topN = 3,
  bucketMargin = 0.1,
  minSimilarity = 0.5,
  contextWeight = 0.2
) => {
  const normalizedSlotPermissibleVals = slotPermissibleVals.map(preprocessStr);
  const slotPermissibleValsEmbeddings = await embedTerms(
    normalizedSlotPermissibleVals,
    client
  );

  const slotEmbedding = await embedTerms([slotDescription], client);

  const results = await Promise.all(
    Object.keys(mappingTerms.terms)
      .sort()
      .map(async (category) => {
        const terms = mappingTerms.terms[category];
        const normalizedTerms = terms.map(preprocessStr);
        const termEmbeddings = await embedTerms(normalizedTerms, client);
        const contextualizedTermEmbeddings = termEmbeddings.map((vec) =>
          vec.map(
            (v, i) =>
              (1 - contextWeight) * v + contextWeight * slotEmbedding[0][i]
          )
        );

        const categoryResults = terms.map((term, i) => {
          // TODO similar try/catch to mapBatch. Abstract if done a third time.
          try {
            const similarities = computeSimilarities(
              contextualizedTermEmbeddings[i],
              slotPermissibleVals,
              slotPermissibleValsEmbeddings
            );

            const filteredSimilarities = similarities.filter(
              (s) => s.score >= minSimilarity
            );

            const topMatches =
              filteredSimilarities.length > 0
                ? bucketizeSimilarities(
                    filteredSimilarities,
                    bucketMargin,
                    topN
                  )
                : [];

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

export { embedTerms, computeSimilarities, bucketizeSimilarities };

export default embeddingCosineSimilarities;
