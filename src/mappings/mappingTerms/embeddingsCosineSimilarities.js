import { OpenAI } from 'openai';
import similarity from 'compute-cosine-similarity';
import Types from '../../types.js';
import preprocessStr from '../../utils/preprocessing.js';

/**
 * Identify terms suitable for embedding and return their values and original
 * indices.
 *
 * Each suitable term is represented by an object containing the term and its
 * index in the provided list. Terms unlikely to produce meaningful embeddings
 * are excluded.
 *
 * A term is considered suitable for embedding when:
 * - It is not an empty string.
 * - It does not contain only whitespace.
 * @param {string[]} terms - Terms to evaluate.
 * @returns {{index: number, term: string}[]}
 *  Suitable terms and their original indices.
 * @example
 * getEmbeddableTerms(['apple', '', 'banana']);
 * // => [
 * //   { index: 0, term: 'apple' },
 * //   { index: 2, term: 'banana' }
 * // ]
 */
const getEmbeddableTerms = (terms) =>
  terms
    .map((term, i) => (term.trim().length > 0 ? { index: i, term } : null))
    .filter((e) => e !== null);

/**
 * Requests embeddings for a list of non-empty terms using the OpenAI
 * embeddings API, splitting the terms across requests according to `batchSize`.
 *
 * Embeddings are returned in the same order as the input terms.
 * @param {string[]} terms
 *  Non-empty terms to embed.
 * @param {OpenAI} client
 *  Configured OpenAI client.
 * @param {number} batchSize
 *  Positive integer specifying the maximum number of terms per request.
 *  // todo validate this in embedTerms
 * @returns {Promise<number[][]>}
 *  Matrix of embeddings corresponding positionally to `terms`.
 */
const requestEmbeddingsInBatches = async (terms, client, batchSize) => {
  const embeddings = [];
  for (let i = 0; i < terms.length; i += batchSize) {
    const batch = terms.slice(i, i + batchSize);

    // eslint-disable-next-line no-console
    console.log(
      `[requestEmbeddingsInBatches] Embedding batch ${i / batchSize + 1} of ` +
        `${Math.ceil(terms.length / batchSize)} ` +
        `(size ${batch.length})`
    );

    // eslint-disable-next-line no-await-in-loop
    const response = await client.embeddings.create({
      model: 'text-embedding-3-small',
      input: batch,
    });

    embeddings.push(...response.data.map((d) => d.embedding));
  }
  return embeddings;
};

/**
 * Reconstructs the original term-to-embedding alignment after non-embeddable
 * terms have been excluded by `getEmbeddableTerms`.
 *
 * Combines the indexed terms returned by `getEmbeddableTerms` with the
 * embeddings returned by `requestEmbeddingsInBatches`, inserting zero vectors
 * at the positions of terms that were not embedded.
 * @param {{index: number, term: string}[]} embeddableTerms
 *  `getEmbeddableTerms` return value.
 * @param {number[][]} termEmbeddings
 *  `requestEmbeddingsInBatches` return value.
 * @param {number} numTerms
 *  Positive integer specifying number of terms originally passed to
 *  `getEmbeddableTerms`.
 * @returns {number[][]}
 *  Embeddings corresponding positionally to the original term list.
 */
const reconstructEmbeddings = (embeddableTerms, termEmbeddings, numTerms) => {
  const embeddingDim = termEmbeddings[0]?.length ?? 1536;

  const embeddings = Array.from({ length: numTerms }, () =>
    Array(embeddingDim).fill(0)
  );

  embeddableTerms.forEach(({ index }, i) => {
    embeddings[index] = termEmbeddings[i];
  });

  return embeddings;
};

/**
 * Generates vector embeddings for terms using the OpenAI embeddings API.
 *
 * Empty and whitespace-only terms are excluded from API requests and
 * represented by zero vectors in the returned embedding matrix. Embeddings
 * retain the positional alignment of the original `terms` array.
 *
 * Terms are embedded in batches according to `batchSize`. Zero-vector
 * dimensionality is inferred from generated embeddings when available, with a
 * fallback of 1536 dimensions for `text-embedding-3-small`.
 * @param {string[]} terms - Terms to embed.
 * @param {OpenAI} client - Configured OpenAI client.
 * @param {number} [batchSize]
 *  Positive integer specifying the maximum number of terms per API request.
 * @returns {Promise<number[][]>}
 *  Embeddings corresponding positionally to the input terms.
 * @throws {TypeError}
 *  If `batchSize` is not a positive integer.
 */
// TODO used elsewhere in another file; pull out of file if used a third time
const embedTerms = async (terms, client, batchSize = 100) => {
  const validBatchSize = Number.isInteger(batchSize) && batchSize > 0;
  if (!validBatchSize) {
    throw TypeError('[embedTerms] batchSize must be a positive integer');
  }

  const embeddableTerms = getEmbeddableTerms(terms);
  const termEmbeddings = await requestEmbeddingsInBatches(
    embeddableTerms.map(({ term }) => term),
    client,
    batchSize
  );
  return reconstructEmbeddings(embeddableTerms, termEmbeddings, terms.length);
};

/**
 * Contextualizes a list of input embeddings using a description embedding,
 * providing additional information about what the input data represents.
 * @param {number[][]} inputEmbeddings
 *  Array of input embeddings.
 * @param {number[]} descriptionEmbedding
 *  Description embedding.
 * @param {number} contextWeight
 *  Weight of the description embedding when combined with each input
 *  embedding. The contribution of the input embedding is implicitly
 *  (1 - contextWeight).
 * @returns {number[][]}
 *  Contextualized embeddings corresponding positionally to the original input
 *  embeddings.
 */
const contextualizeEmbeddings = (
  inputEmbeddings,
  descriptionEmbedding,
  contextWeight
) =>
  inputEmbeddings.map((inputEmbedding) =>
    inputEmbedding.map(
      (v, i) =>
        (1 - contextWeight) * v + contextWeight * descriptionEmbedding[i]
    )
  );

/**
 * Computes cosine similarity scores between a term embedding and multiple
 * target term embeddings.
 * @param {number[]} termEmbedding
 *  Embedding of a single term.
 * @param {string[]} targetTerms
 *  A list of target terms corresponding positionally to `targetTermEmbeddings`.
 * @param {number[][]} targetTermEmbeddings
 *  A list of target term embeddings to compare against `termEmbedding`.
 * @returns {{value: string, score: number}[]}
 *  Target terms and their cosine similarity scores relative to `termEmbedding`.
 */
// TODO used elsewhere in another file; pull out of file if used a third time
const computeSimilarities = (
  termEmbedding,
  targetTerms,
  targetTermEmbeddings
) =>
  targetTermEmbeddings.map((targetTermEmbedding, i) => ({
    value: targetTerms[i],
    score: similarity(termEmbedding, targetTermEmbedding),
  }));

/**
 * Given a `computeSimilarities` return value ordered by descending score, group
 * adjacent similarities whose scores differ by no more than `margin`.
 * @param {{value: string, score: number}[]} similarities
 *  `computeSimilarities` output, sorted by descending score.
 * @param {number} margin
 *  // TODO validate in outer fn
 *  Non-negative number specifying the maximum allowed difference between
 *  adjacent similarities grouped together in the return value.
 * @returns {{value: string, score: number}[][]}
 *  Groups of adjacent similarities whose scores fall within `margin` of the
 *  preceding similarity in the ordered input.
 * @example
 *  const similarities = [
 *  { value: 'apple', score: 0.95 },
 *  { value: 'apples', score: 0.92 },
 *  { value: 'pear', score: 0.80 },
 *  { value: 'pears', score: 0.78 },
 *  ];
 *  groupSimilaritiesByMargin(similarities, 0.05);
 *  // => [
 *  //     [
 *  //       { value: 'apple', score: 0.95 },
 *  //       { value: 'apples', score: 0.92 },
 *  //     ],
 *  //     [
 *  //       { value: 'pear', score: 0.80 },
 *  //       { value: 'pears', score: 0.78 },
 *  //     ],
 *  //   ]
 */
const groupSimilaritiesByMargin = (similarities, margin) =>
  similarities.reduce((groups, thisSimilarity) => {
    const currentGroup = groups.at(-1);
    const previousSimilarity = currentGroup?.at(-1);

    if (
      !previousSimilarity ||
      previousSimilarity.score - thisSimilarity.score > margin + Number.EPSILON
    ) {
      groups.push([thisSimilarity]);
    } else {
      currentGroup.push(thisSimilarity);
    }

    return groups;
  }, []);

/**
 * Groups `computeSimilarities` output into buckets based on a given margin and
 * returns the top N values in descending order of similarity. Items within the
 * same bucket are sorted lexicographically by their value.
 *
 * This function is useful when you want to treat values with very similar
 * scores as equivalent and ensure deterministic ordering within those groups.
 * @param {{value: string, score: number}[]} similarities - See the output of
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
 * Transform a [MappingRequest]{@link Types.MappingRequest} into a
 * [MappingResult]{@link Types.MappingResult} using OpenAI embeddings and cosine
 * similarity.
 *
 * For each input term in `mappingRequest`, the function:
 * 1. Computes embeddings for the term, optionally incorporating
 *    `fieldDescription` as context (weighted by `contextWeight`).
 * 2. Computes cosine similarity against all `targetTerms`.
 * 3. Filters candidates below `minSimilarity`.
 * 4. Returns the top `topN` most similar values, grouping near-equal scores
 *    using `bucketMargin`. Near-equal matches are ultimately sorted
 *    lexicographically.
 * @param {Types.MappingRequest} mappingRequest
 *  `MappingRequest` input.
 * @param {OpenAI} client
 *  Configured OpenAI client.
 * @param {number} [topN] -
 *  Maximum number of mapping candidates to return for each input term.
 * @param {number} [bucketMargin]
 *  Maximum allowed difference between scores for values to be considered in the
 *  same similarity bucket.
 * @param {number} [minSimilarity]
 *  Minimum similarity score required for a value to be included in the output.
 * @param {number} [contextWeight]
 *  The weight of the `fieldDescription` when combined with the term embeddings.
 *  The contribution of the term is implicitly (1 - contextWeight).
 * @returns {Promise<Types.MappingResult>}
 *  `MappingResult` output.
 */
const embeddingCosineSimilarities = async (
  mappingRequest,
  client,
  topN = 3,
  bucketMargin = 0.1,
  minSimilarity = 0.5,
  contextWeight = 0.2
) => {
  const { fieldName, fieldDescription, inputTerms, targetTerms } =
    mappingRequest;

  const normalizedInputTerms = inputTerms.map(preprocessStr);
  // eslint-disable-next-line no-console
  console.log(
    `[embeddingCosineSimilarities] Embedding terms from ${fieldName}`
  );
  const normalizedInputTermEmbeddings = await embedTerms(
    normalizedInputTerms,
    client
  );

  const [descriptionEmbedding] = await embedTerms([fieldDescription], client);
  const contextualizedInputTermEmbeddings = contextualizeEmbeddings(
    normalizedInputTermEmbeddings,
    descriptionEmbedding,
    contextWeight
  );

  const normalizedTargetTerms = targetTerms.map(preprocessStr);
  const normalizedTargetTermEmbeddings = await embedTerms(
    normalizedTargetTerms,
    client
  );

  return Object.fromEntries(
    contextualizedInputTermEmbeddings.map(
      (contextualizedInputTermEmbedding, i) => {
        const similarities = computeSimilarities(
          contextualizedInputTermEmbedding,
          targetTerms,
          normalizedTargetTermEmbeddings
        );
        const filteredSimilarities = similarities.filter(
          (s) => s.score >= minSimilarity
        );
        return [
          inputTerms[i],
          bucketizeSimilarities(filteredSimilarities, bucketMargin, topN),
        ];
      }
    )
  );
};

export {
  getEmbeddableTerms,
  requestEmbeddingsInBatches,
  reconstructEmbeddings,
  embedTerms,
  contextualizeEmbeddings,
  computeSimilarities,
  groupSimilaritiesByMargin,
  bucketizeSimilarities,
};

export default embeddingCosineSimilarities;
