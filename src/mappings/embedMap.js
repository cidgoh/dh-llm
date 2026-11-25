import similarity from 'compute-cosine-similarity';
import { z } from 'zod';
import Types from '../types.js';
import { rankTermCandidateScoresByMargin } from '../utils/termCandidates.js';
import batchItems from '../utils/batchItems.js';
import preprocessStr from '../utils/preprocessStr.js';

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
 * Requests embeddings for a list of non-empty terms using a specified
 * {@link Types.EmbeddingsClient EmbeddingsClient} and
 * {@link Types.EmbeddingsModel EmbeddingsModel}, splitting the terms
 * across requests according to `batchSize`.
 *
 * Embeddings are returned in the same order as the input terms.
 * @param {string[]} terms
 *  Non-empty terms to embed.
 * @param {Types.EmbeddingsClient} client
 *  `EmbeddingsClient` input.
 * @param {Types.EmbeddingsModel} embeddingsModel
 *  `EmbeddingsModel` input.
 * @param {number} batchSize
 *  Positive integer specifying the maximum number of terms per request.
 * @returns {Promise<number[][]>}
 *  Matrix of embeddings corresponding positionally to `terms`.
 */
const requestEmbeddingsInBatches = async (
  terms,
  client,
  embeddingsModel,
  batchSize
) => {
  const batches = batchItems(terms, batchSize);

  const batchEmbeddings = await Promise.all(
    batches.map(async (batch, i) => {
      // eslint-disable-next-line no-console
      console.log(
        `[requestEmbeddingsInBatches] Embedding batch ${i + 1} of ` +
          `${batches.length} (size ${batch.length})`
      );

      const response = await client.embeddings.create({
        model: embeddingsModel,
        input: batch,
      });

      return response.data.map(({ embedding }) => embedding);
    })
  );

  return validateEmbeddings(batchEmbeddings.flat(), terms.length);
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
 * Generates vector embeddings for terms using a specified
 * {@link Types.EmbeddingsClient EmbeddingsClient} and
 * {@link Types.EmbeddingsModel EmbeddingsModel}.
 *
 * Empty and whitespace-only terms are excluded from API requests and
 * represented by zero vectors in the returned embedding matrix. Embeddings
 * retain the positional alignment of the original `terms` array.
 *
 * Terms are embedded in batches according to `batchSize`. Zero-vector
 * dimensionality is inferred from generated embeddings when available, with a
 * fallback of 1536 dimensions consistent with the OpenAI model
 * `text-embedding-3-small`.
 * @param {string[]} terms - Terms to embed.
 * @param {Types.EmbeddingsClient} client - `EmbeddingsClient` input.
 * @param {Types.EmbeddingsModel} embeddingsModel - `EmbeddingsModel` input.
 * @param {number} [batchSize]
 *  Positive integer specifying the maximum number of terms per API request.
 * @returns {Promise<number[][]>}
 *  Embeddings corresponding positionally to the input terms.
 */
const embedTerms = async (terms, client, embeddingsModel, batchSize = 100) => {
  const embeddableTerms = getEmbeddableTerms(terms);
  const termEmbeddings = await requestEmbeddingsInBatches(
    embeddableTerms.map(({ term }) => term),
    client,
    embeddingsModel,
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
 * Embedding of a single input term.
 * @param {string[]} targetTerms
 * Target terms corresponding positionally to `targetTermEmbeddings`.
 * @param {number[][]} targetTermEmbeddings
 * Target term embeddings to compare against `termEmbedding`.
 * @returns {{[candidate: string]: number}}
 * Candidate target terms and their cosine similarity scores.
 */
const computeSimilarities = (
  termEmbedding,
  targetTerms,
  targetTermEmbeddings
) =>
  Object.fromEntries(
    targetTermEmbeddings.map((targetTermEmbedding, i) => [
      targetTerms[i],
      similarity(termEmbedding, targetTermEmbedding),
    ])
  );

/**
 * Transforms a {@link Types.MappingRequest MappingRequest} into a
 * {@link Types.MappingResult MappingResult} using embeddings and cosine
 * similarity.
 *
 * For each input term in `mappingRequest`, the function:
 * 1. Generates embeddings for the input and target terms using
 *    {@link embedTerms}.
 * 2. Contextualizes input embeddings with `fieldDescription` using
 *    {@link contextualizeEmbeddings}.
 * 3. Computes cosine similarity scores for each target term using
 *    {@link computeSimilarities}.
 * 4. Excludes candidates with similarity scores below `minSimilarity`.
 * 5. Ranks the remaining candidates using
 *    {@link rankTermCandidateScoresByMargin}.
 * @param {Types.MappingRequest} mappingRequest
 * `MappingRequest` input.
 * @param {Types.EmbeddingsClient} client
 * `EmbeddingsClient` input.
 * @param {Types.EmbeddingsModel} embeddingsModel
 * `EmbeddingsModel` input.
 * @param {object} [options]
 * Mapping options.
 * @param {number} [options.topN]
 * Maximum number of candidate mappings returned for each input term.
 * @param {number} [options.groupMargin]
 * Margin used by {@link rankTermCandidateScoresByMargin} to group candidates
 * with similar cosine similarity scores before ranking.
 * @param {number} [options.minSimilarity]
 * Minimum similarity score required for a target term to remain a mapping
 * candidate.
 * @param {number} [options.contextWeight]
 * Weight applied to the `fieldDescription` embedding by
 * {@link contextualizeEmbeddings}. The input-term embedding receives the
 * complementary weight (1 - contextWeight).
 * @returns {Promise<Types.MappingResult>}
 * `MappingResult` output.
 */
const embedMap = async (
  mappingRequest,
  client,
  embeddingsModel,
  { topN = 3, groupMargin = 0.1, minSimilarity = 0.5, contextWeight = 0.2 } = {}
) => {
  const { fieldName, fieldDescription, inputTerms, targetTerms } =
    mappingRequest;

  const normalizedInputTerms = inputTerms.map(preprocessStr);
  // eslint-disable-next-line no-console
  console.log(`[embedMap] Embedding terms from ${fieldName}`);
  const normalizedInputTermEmbeddings = await embedTerms(
    normalizedInputTerms,
    client,
    embeddingsModel
  );

  const [descriptionEmbedding] = await embedTerms(
    [fieldDescription],
    client,
    embeddingsModel
  );
  const contextualizedInputTermEmbeddings = contextualizeEmbeddings(
    normalizedInputTermEmbeddings,
    descriptionEmbedding,
    contextWeight
  );

  const normalizedTargetTerms = targetTerms.map(preprocessStr);
  const normalizedTargetTermEmbeddings = await embedTerms(
    normalizedTargetTerms,
    client,
    embeddingsModel
  );

  const termCandidateScores = Object.fromEntries(
    contextualizedInputTermEmbeddings.map(
      (contextualizedInputTermEmbedding, i) => {
        const candidateScores = computeSimilarities(
          contextualizedInputTermEmbedding,
          targetTerms,
          normalizedTargetTermEmbeddings
        );

        const filteredCandidateScores = Object.fromEntries(
          Object.entries(candidateScores).filter(
            ([, score]) => score >= minSimilarity
          )
        );

        return [inputTerms[i], filteredCandidateScores];
      }
    )
  );

  // `TermCandidates` is currently identical to `MappingResult`
  return rankTermCandidateScoresByMargin(
    termCandidateScores,
    groupMargin,
    topN
  );
};

export {
  getEmbeddableTerms,
  requestEmbeddingsInBatches,
  reconstructEmbeddings,
  embedTerms,
  contextualizeEmbeddings,
  computeSimilarities,
  validateEmbeddings,
};

export default embedMap;
