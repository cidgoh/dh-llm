import z from 'zod';
import { OpenAI } from 'openai';
import similarity from 'compute-cosine-similarity';
import Types from '../../types';
import createOpenAIClient from '../../lib/openaiClient';
import mapBatch from './mapBatch';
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

  // TODO: change from single linkage to complete linkage
  // Single linkage (original code)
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

  // Complete linkage (new code)
  let anchorScore = null;
  const buckets2 = [];

  sorted.forEach((item) => {
    /*
    let's say sorted =
 [{ value: 'a', score: 0.9 },
  { value: 'b', score: 0.8 },
  { value: 'c', score: 0.7 },
  { value: 'd', score: 0.6 }]
  and margin = 0.1. We want a and b to be in the same bucket,
  and c and d to be in the same bucket. There would be two buckets.
  under buckets2 (the object), it would look like this
  buckets2 = [[sub-bucket 1 with a, b],[sub-bucket 2 with c, d]]
  Make a bucket with range 0.9 to 0.9-margin.
  Call 0.9 the anchorScore (because it anchors the bucket).
  Put values into the bucket if their score is in range.
  0.9-0.8 = 0.1 = margin.
  But we want 0.8 to be in the same bucket as 0.9, but not 0.7.

  Options: >=, >, <, and <=
  We want to INCLUDE items if they're in range.
  >= : 0.9-0.8 = 0.1 >= margin, we would make a new bucket = BAD
  >  : 0.9-0.8 = 0.1 is not > margin, we would NOT make a new bucket = GOOD
  <  : 0.9-0.8 = 0.1 is not < margin, we would NOT make a new bucket = GOOD
  <= : 0.9-0.8 = 0.1 >= margin, we would make a new bucket = BAD
  So options: > and < now.
  > : 0.9-0.7 = 0.2 > 0.1=margin, we would MAKE a new bucket = GOOD
  < : 0.9-0.7 = 0.2 is not < 0.1=margin, we would not make a new bucket = BAD

  So we define buckets based on the difference (0.9-0.8) > margin.

  0.1 is not > margin, so it can go in the same bucket.
  Then when we hit c (score = 0.7). 0.9-0.7 = 0.2 > margin
  Now we make a new bucket.
  And THEN we define the new anchorScore to be 0.7, anchor the new bucket.
  etc.
     */
    if (anchorScore === null || Math.abs(anchorScore - item.score) > margin) {
      // the current item is NOT in range of the anchorScore
      /*
       * for the first item 0.9: 0.9 is bigger than margin 0.1
       * therefore we go this branch.
       * for the second item 0.8: 0.9-0.8 = 0.1 which is
       * NOT bigger than margin 0.1
       * so we go to the "else" branch
       * for the third item 0.7: 0.9-0.7 = 0.2 which
       * IS bigger than margin
       * so we keep going in this branch
       */
      // make a new sub-bucket containing the current item
      buckets2.push([item]);
      // update anchorScore to be the current item's score
      anchorScore = item.score;
    } else {
      // the current item IS in range of the anchorScore
      // plop the current item into the current sub-bucket
      buckets2[buckets2.length - 1].push(item);
    }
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
 * The function embeds all input terms and permissible values, applies optional
 * contextual weighting using the slot description, and computes cosine
 * similarities for each term against all permissible values. Similar results
 * are grouped into buckets using `bucketMargin`, and up to `topN` buckets are
 * returned. Values inside each bucket are sorted lexicographically.
 *
 * Terms with no permissible values meeting the `minSimilarity` threshold
 * receive their original term as the output.
 *
 * Embeddings are reused for normalized duplicate terms to improve consistency.
 * All results are processed through [`mapBatch`]{@link mapBatch}.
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
 * @returns {Promise<Types.MappingTermsResults>} Mapping results validated
 *  against the schema.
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
  const flatTerms = Object.values(mappingTerms.terms).flat();
  const normalizedFlatTerms = flatTerms.map(preprocessStr);
  const flatTermEmbeddings = await embedTerms(normalizedFlatTerms, client);

  const slotEmbedding = await embedTerms([slotDescription], client);
  const contextualizedFlatTermEmbeddings = flatTermEmbeddings.map((vec) =>
    vec.map(
      (v, i) => (1 - contextWeight) * v + contextWeight * slotEmbedding[0][i]
    )
  );

  const normalizedSlotPermissibleVals = slotPermissibleVals.map(preprocessStr);
  const slotPermissibleValsEmbeddings = await embedTerms(
    normalizedSlotPermissibleVals,
    client
  );

  // For duplicate normalized terms, this points to the earlier index
  const termIndexMap = {};
  normalizedFlatTerms.forEach((term, i) => {
    if (!(term in termIndexMap)) {
      termIndexMap[term] = i;
    }
  });

  return mapBatch(async (term) => {
    // We stored normalized terms in the map, so normalize here
    const idx = termIndexMap[preprocessStr(term)];
    // For duplicate terms, we will re-use the earlier embedding
    const contextualizedTermEmbedding = contextualizedFlatTermEmbeddings[idx];

    const similarities = computeSimilarities(
      contextualizedTermEmbedding,
      slotPermissibleVals,
      slotPermissibleValsEmbeddings
    );

    const filteredSimilarities = similarities.filter(
      (s) => s.score >= minSimilarity
    );
    return bucketizeSimilarities(filteredSimilarities, bucketMargin, topN);
  }, mappingTerms);
};

export { embedTerms, computeSimilarities, bucketizeSimilarities };

export default embeddingCosineSimilarities;
