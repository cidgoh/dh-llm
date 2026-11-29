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
 * Embeddings are returned in the same order as the input terms and validated
 * for expected count and consistent dimensionality across batches.
 * An empty list of terms returns an empty list without making API requests.
 * @param {string[]} terms
 *  Non-empty terms to embed, as per the criteria in {@link getEmbeddableTerms}.
 * @param {Types.EmbeddingsClient} client
 *  `EmbeddingsClient` input.
 * @param {Types.EmbeddingsModel} embeddingsModel
 *  `EmbeddingsModel` input.
 * @param {number} batchSize
 *  Positive integer specifying the maximum number of terms per request.
 * @returns {Promise<number[][]>}
 *  Matrix of embeddings corresponding positionally to `terms`.
 * @throws {z.ZodError}
 *  If the embeddings have an unexpected count or inconsistent dimensions.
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
 * The function:
 * 1. Normalizes input and target terms, excluding empty or whitespace-only
 * terms from embedding requests.
 * 2. Returns empty mappings if no embeddable input or target terms exist.
 * 3. Generates embeddings using {@link requestEmbeddingsInBatches} and
 * validates dimensional consistency across all embedding requests.
 * 4. Optionally contextualizes input embeddings using `fieldDescription`
 * and {@link contextualizeEmbeddings}.
 * 5. Computes cosine similarity scores using {@link computeSimilarities},
 * excluding candidates with scores below `minSimilarity`.
 * 6. Ranks the remaining candidates using
 * {@link rankTermCandidateScoresByMargin}.
 *
 * Original input and target term values are preserved in the result.
 * Non-embeddable input terms receive empty mappings.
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
 * complementary weight (1 - contextWeight). Contextualization is skipped
 * when the description is empty or the weight is zero.
 * @param {number} [options.batchSize]
 * Positive integer specifying the maximum number of terms to embed at a time.
 * @returns {Promise<Types.MappingResult>}
 * `MappingResult` output.
 */
const embedMap = async (
  mappingRequest,
  client,
  embeddingsModel,
  {
    topN = 3,
    groupMargin = 0.1,
    minSimilarity = 0.5,
    contextWeight = 0.2,
    batchSize = 100,
  } = {}
) => {
  const { fieldName, fieldDescription, inputTerms, targetTerms } =
    mappingRequest;

  const normalizedInputTerms = inputTerms.map(preprocessStr);
  const embeddableInputTerms = getEmbeddableTerms(normalizedInputTerms);

  const normalizedTargetTerms = targetTerms.map(preprocessStr);
  const embeddableTargetTerms = getEmbeddableTerms(normalizedTargetTerms);

  // No mappings possible
  if (embeddableInputTerms.length === 0 || embeddableTargetTerms.length === 0) {
    return Object.fromEntries(inputTerms.map((term) => [term, []]));
  }

  // eslint-disable-next-line no-console
  console.log(`[embedMap] Embedding terms from ${fieldName}`);
  const normalizedInputTermEmbeddings = await requestEmbeddingsInBatches(
    embeddableInputTerms.map(({ term }) => term),
    client,
    embeddingsModel,
    batchSize
  );

  const normalizedTargetTermEmbeddings = await requestEmbeddingsInBatches(
    embeddableTargetTerms.map(({ term }) => term),
    client,
    embeddingsModel,
    batchSize
  );

  let descriptionEmbedding;
  if (fieldDescription.trim().length > 0 && contextWeight !== 0) {
    [descriptionEmbedding] = await requestEmbeddingsInBatches(
      [fieldDescription],
      client,
      embeddingsModel,
      batchSize
    );
  }

  // Validate dimensional consistency across all embedding requests.
  const allEmbeddings = [
    ...normalizedInputTermEmbeddings,
    ...normalizedTargetTermEmbeddings,
    ...(descriptionEmbedding ? [descriptionEmbedding] : []),
  ];
  validateEmbeddings(allEmbeddings, allEmbeddings.length);

  const contextualizedInputTermEmbeddings = descriptionEmbedding
    ? contextualizeEmbeddings(
        normalizedInputTermEmbeddings,
        descriptionEmbedding,
        contextWeight
      )
    : normalizedInputTermEmbeddings;

  const termCandidateScores = Object.fromEntries(
    inputTerms.map((term) => [term, {}])
  );

  const embeddableTargetLabels = embeddableTargetTerms.map(
    ({ index }) => targetTerms[index]
  );
  contextualizedInputTermEmbeddings.forEach(
    (contextualizedInputTermEmbedding, i) => {
      const candidateScores = computeSimilarities(
        contextualizedInputTermEmbedding,
        embeddableTargetLabels,
        normalizedTargetTermEmbeddings
      );

      termCandidateScores[inputTerms[embeddableInputTerms[i].index]] =
        Object.fromEntries(
          Object.entries(candidateScores).filter(
            ([, score]) => score >= minSimilarity
          )
        );
    }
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
  contextualizeEmbeddings,
  computeSimilarities,
  validateEmbeddings,
};

export default embedMap;
