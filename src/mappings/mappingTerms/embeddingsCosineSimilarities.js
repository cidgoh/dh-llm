import { OpenAI } from 'openai';
import similarity from 'compute-cosine-similarity';
import { z } from 'zod';
import Types from '../../types.js';
import batchItems from '../../utils/batchItems.js';
import preprocessStr from '../../utils/preprocessStr.js';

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
 * Validates embeddings returned for a batch of terms.
 *
 * Ensures that the number of embeddings corresponds to the number of terms
 * submitted for embedding and that all embeddings have consistent
 * dimensionality.
 * @param {number[][]} embeddings
 * Embeddings returned by the embeddings API.
 * @param {number} expectedLength
 * Number of terms submitted for embedding.
 * @returns {number[][]}
 * Validated embeddings.
 * @throws {z.ZodError}
 * If the embeddings have an unexpected length or inconsistent dimensions.
 */
const validateEmbeddings = (embeddings, expectedLength) => {
  const schema = z
    .array(z.array(z.number()).min(1))
    .length(expectedLength)
    .refine(
      (values) =>
        values.length === 0 ||
        values.every((embedding) => embedding.length === values[0].length),
      'Embeddings must have consistent dimensions'
    );

  return schema.parse(embeddings);
};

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
  const batches = batchItems(terms, batchSize);

  const batchEmbeddings = await Promise.all(
    batches.map(async (batch, i) => {
      // eslint-disable-next-line no-console
      console.log(
        `[requestEmbeddingsInBatches] Embedding batch ${i + 1} of ` +
          `${batches.length} (size ${batch.length})`
      );

      const response = await client.embeddings.create({
        model: 'text-embedding-3-small',
        input: batch,
      });

      return response.data.map(({ embedding }) => embedding);
    })
  );

  return batchEmbeddings.flat();
};

/**
 * Reconstructs the original term-to-embedding alignment after non-embeddable
 * terms have been excluded by {@link getEmbeddableTerms}.
 *
 * Combines the indexed terms returned by {@link getEmbeddableTerms} with the
 * embeddings returned by {@link requestEmbeddingsInBatches}, inserting zero
 * vectors at the positions of terms that were not embedded.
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
 */
// TODO used elsewhere in another file; pull out of file if used a third time
const embedTerms = async (terms, client, batchSize = 100) => {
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
 * Given a {@link computeSimilarities} return value ordered by descending score,
 * group adjacent similarities whose scores differ by no more than `margin`.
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
 * Ranks {@link computeSimilarities} output by descending score, treating
 * adjacent scores within `margin` as equivalent for ranking purposes.
 *
 * Similarities within the same group are ordered lexicographically by value to
 * ensure deterministic results. The ranked values are then limited to `topN`.
 * @param {{value: string, score: number}[]} similarities
 *  `computeSimilarities` output to rank.
 * @param {number} margin
 *  Non-negative maximum score difference between adjacent similarities to
 *  consider equivalent for ranking.
 * @param {number} topN
 *  Maximum number of ranked values to return.
 * @returns {string[]}
 *  Top ranked values, ordered by similarity group and lexicographically within
 *  each group.
 */
function rankSimilarities(similarities, margin, topN) {
  const sortedSimilarities = [...similarities].sort(
    (a, b) => b.score - a.score
  );

  const groupedSimilarities = groupSimilaritiesByMargin(
    sortedSimilarities,
    margin
  );

  // Deterministic sort within each group and flatten
  return groupedSimilarities
    .map((group) => [...group].sort((a, b) => a.value.localeCompare(b.value)))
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
 * 1. Generates embeddings for the input and target terms using
 *    {@link embedTerms}.
 * 2. Contextualizes input embeddings with `fieldDescription` using
 *    {@link contextualizeEmbeddings}.
 * 3. Computes cosine similarity against each `targetTerm` using
 *    {@link computeSimilarities}.
 * 4. Excludes candidates with similarity scores below `minSimilarity`.
 * 5. Ranks the remaining candidates using {@link rankSimilarities}.
 * @param {Types.MappingRequest} mappingRequest
 *  `MappingRequest` input.
 * @param {OpenAI} client
 *  Configured OpenAI client.
 * @param {number} [topN] -
 *  Maximum number of mapping candidates returned for each input term by
 *  {@link rankSimilarities}.
 * @param {number} [groupMargin]
 *  Non-negative maximum score difference used by `rankSimilarities` when
 *  grouping adjacent similarities.
 * @param {number} [minSimilarity]
 *  Minimum similarity score required for a target term to remain a mapping
 *  candidate.
 * @param {number} [contextWeight]
 *  Weight applied to the `fieldDescription` embedding by
 *  `contextualizeEmbeddings`. The input-term embedding receives the
 *  complementary weight (1 - contextWeight).
 * @returns {Promise<Types.MappingResult>}
 *  `MappingResult` output.
 */
const embeddingCosineSimilarities = async (
  mappingRequest,
  client,
  topN = 3,
  groupMargin = 0.1,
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
          rankSimilarities(filteredSimilarities, groupMargin, topN),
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
  rankSimilarities,
  validateEmbeddings,
};

export default embeddingCosineSimilarities;
