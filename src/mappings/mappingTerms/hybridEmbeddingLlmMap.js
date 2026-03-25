import { OpenAI } from 'openai';
import Types from '../../types';
import createOpenAIClient from '../../lib/openaiClient';
import embeddingCosineSimilarities, {
  computeSimilarities,
  embedTerms,
} from './embeddingsCosineSimilarities';
import { callLLM } from './llmMapping';
import preprocessStr from '../../utils/preprocessing';

/**
 * TODO
 * @param {Types.MappingTerms} mappingTerms - MappingTerms with terms to map.
 * @param {string[]} slotPermissibleVals - See {@link hybridEmbeddingLlmMap}.
 * @param {string} slotDescription - See {@link hybridEmbeddingLlmMap}.
 * @param {OpenAI} client - See {@link hybridEmbeddingLlmMap}.
 * @param {number} [topK] - See {@link hybridEmbeddingLlmMap}.
 * @param {number} [minSimilarity] - See {@link hybridEmbeddingLlmMap}.
 * @param {number} [contextWeight] - See {@link hybridEmbeddingLlmMap}.
 * @returns {object} TODO
 * TODO similar to embeddingCosineSimilarities; abstract if third occurrence
 */
const retrieveCandidatesWithEmbeddings = async (
  mappingTerms,
  slotPermissibleVals,
  slotDescription,
  client,
  // TODO remove suppressions
  // eslint-disable-next-line no-unused-vars
  topK = 20,
  // eslint-disable-next-line no-unused-vars
  minSimilarity = 0.5,
  // eslint-disable-next-line no-unused-vars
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

  const result = {};
  flatTerms.forEach((term, idx) => {
    const contextualizedTermEmbedding = contextualizedFlatTermEmbeddings[idx];

    const similarities = computeSimilarities(
      contextualizedTermEmbedding,
      slotPermissibleVals,
      slotPermissibleValsEmbeddings
    );

    const filteredSimilarities = similarities.filter(
      (s) => s.score >= minSimilarity
    );

    result[term] = filteredSimilarities
      .toSorted((a, b) => b.score - a.score)
      .slice(0, topK)
      .map((s) => s.value);
  });
  return result;
};

/**
 * TODO
 * @param {object} candidates - TODO
 * @param {string[]} slotPermissibleVals - See {@link hybridEmbeddingLlmMap}
 * @param {string} slotDescription - See {@link hybridEmbeddingLlmMap}
 * @param {OpenAI} client - See {@link hybridEmbeddingLlmMap}
 * @param {number} [topN] - See {@link hybridEmbeddingLlmMap}
 * @returns {Promise<object>} - See {@link callLLM}
 */
const batchRerankCandidatesWithLLM = async (
  candidates,
  slotPermissibleVals,
  slotDescription,
  client,
  // TODO remove suppressions
  // eslint-disable-next-line no-unused-vars
  topN = 5
) => ({});

/**
 * TODO
 * @param {Types.MappingTerms} mappingTerms - MappingTerms with terms to map.
 * @param {string[]} slotPermissibleVals - A list of valid target strings to
 *  compare the input terms against. Each term will be mapped to the closest
 *  matches in this list. See {@link MappingTermsResolver#slotPermissibleVals}.
 * @param {string} slotDescription - Used in computing context-weighted
 *  similarity. See {@link embeddingCosineSimilarities}.
 * @param {OpenAI} client - Configured OpenAI client. See
 *  {@link createOpenAIClient}.
 * @param {number} [topN] - Maximum number of candidates in the final,
 *  re-ranked output.
 * @param {number} [topK] - Maximum number of candidates retrieved from the
 *  embeddings retrieval.
 * @param {number} [minSimilarity] - Used in embedding retrieval step. See
 *  {@link embeddingCosineSimilarities}.
 * @param {number} [contextWeight] - Used in embedding retrieval step. See
 *  {@link embeddingCosineSimilarities}.
 * @returns {Types.MappingTermsResults} TODO
 */
const hybridEmbeddingLlmMap = async (
  mappingTerms,
  slotPermissibleVals,
  slotDescription,
  client,
  // TODO remove suppressions
  // eslint-disable-next-line no-unused-vars
  topN = 5,
  // eslint-disable-next-line no-unused-vars
  topK = 20,
  // eslint-disable-next-line no-unused-vars
  minSimilarity = 0.5,
  // eslint-disable-next-line no-unused-vars
  contextWeight = 0.2
) => [];

export { batchRerankCandidatesWithLLM, retrieveCandidatesWithEmbeddings };

export default hybridEmbeddingLlmMap;
