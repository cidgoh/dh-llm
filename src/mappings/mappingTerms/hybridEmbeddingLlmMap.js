import z from 'zod';
import { OpenAI } from 'openai';
import Types from '../../types';
import createOpenAIClient from '../../lib/openaiClient';
import embeddingCosineSimilarities, {
  computeSimilarities,
  embedTerms,
} from './embeddingsCosineSimilarities';
import mapBatch from './mapBatch';
import preprocessStr from '../../utils/preprocessing';

/**
 * TODO
 * @param {Types.MappingTerms} mappingTerms - TODO
 * @param {string[]} slotPermissibleVals - TODO
 * @param {string} slotDescription - TODO
 * @param {OpenAI} client - TODO
 * @param {number} [topK] - TODO
 * @param {number} [minSimilarity] - TODO
 * @param {number} [contextWeight] - TODO
 * @returns {{[key: string]: string[]}} TODO
 * TODO similar to embeddingCosineSimilarities; abstract if third occurrence
 */
const retrieveCandidatesWithEmbeddings = async (
  mappingTerms,
  slotPermissibleVals,
  slotDescription,
  client,
  topK = 20,
  minSimilarity = 0.3,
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
 * @param {{[key: string]: string[]}} candidates - TODO
 * @returns {Array<{key: string, candidate: string}>} TODO
 */
const flattenCandidates = (candidates) =>
  Object.entries(candidates).flatMap(([key, arr]) =>
    arr.map((candidate) => ({ key, candidate }))
  );

/**
 * TODO
 * @param {{[key: string]: string[]}} candidates - TODO
 * @param {string} slotDescription - TODO
 * @returns {string} TODO
 */
const zeroShotBatchRerankPrompt = (candidates, slotDescription) => `
You are ranking candidate vocabulary terms by relevance.

Each key is an input string. Each value is a list of candidate terms.

The input strings represent:
"${slotDescription}"

Inputs may include:
- canonical terms
- spelling/case/spacing variations
- synonyms or abbreviations
- typos or phonetic matches
- loosely related terms
- null-like or invalid/junk values

Task:
For each key, reorder its candidate list from most to least semantically
relevant to the input string.

Rules:
- Do not add, remove, or modify any terms.
- Use each term exactly once.
- Always return the full list (never return an empty or partial list).

Ranking:
1. Rank by semantic relevance (best match first), including fuzzy matches
   (typos, abbreviations, etc.).
2. If multiple terms are equally relevant, sort them alphabetically (A–Z).
3. Apply ranking consistently for identical inputs.

Output:
- Return valid JSON only.
- Keep the same keys.
- Each value must be the reordered array of strings.

Input:
${JSON.stringify(candidates, null, 2)}
`;

/**
 * TODO
 * @param {string} prompt - TODO
 * @param {object} client - TODO
 * @param {{[key: string]: string[]}} candidates - TODO
 * @returns {Promise<object>} TODO
 */
const callLLMWithFixedKeysAndValues = async (prompt, client, candidates) => {
  const schemaProperties = {};

  Object.entries(candidates).forEach(([key, values]) => {
    schemaProperties[key] = {
      type: 'array',
      items: { type: 'string', enum: values },
      minItems: values.length,
      maxItems: values.length,
    };
  });

  const response = await client.responses.create({
    model: 'gpt-5-mini',
    input: prompt,
    text: {
      format: {
        name: 'llmMapping',
        type: 'json_schema',
        schema: {
          type: 'object',
          properties: schemaProperties,
          required: Object.keys(candidates),
          additionalProperties: false,
        },
      },
      verbosity: 'low',
    },
  });

  return JSON.parse(response.output_text);
};

/**
 * TODO
 * @param {string[]} candidateList - TODO
 * @returns {z.ZodObject} TODO
 */
const zeroShotBatchRerankPerKeyOutputSchema = (candidateList) =>
  candidateList.length === 0
    ? z.array(z.string()).length(0)
    : z
        .array(z.enum(candidateList))
        .length(candidateList.length)
        .refine((arr) => new Set(arr).size === arr.length, {
          message: 'Array must not contain duplicates',
        });

/**
 * TODO
 * @param {{[key: string]: string[]}} candidates - TODO
 * @param {string} slotName - TODO
 * @param {string} slotDescription - TODO
 * @param {OpenAI} client - TODO
 * @returns {Promise<object>} - TODO
 */
const batchRerankCandidatesWithLLM = async (
  candidates,
  slotName,
  slotDescription,
  client
) => {
  const prompt = zeroShotBatchRerankPrompt(candidates, slotDescription);

  // eslint-disable-next-line no-console
  console.log(
    '[batchRerankCandidatesWithLLM]',
    `Calling LLM (model=gpt-5-mini, slot=${slotName})`
  );

  const llmResponse = await callLLMWithFixedKeysAndValues(
    prompt,
    client,
    candidates
  );

  return Object.fromEntries(
    Object.entries(candidates).map(([key, candidateList]) => {
      const perKeyOutputSchema =
        zeroShotBatchRerankPerKeyOutputSchema(candidateList);

      try {
        const parsed = perKeyOutputSchema.parse(llmResponse?.[key]);
        return [key, parsed];
      } catch (schemaErr) {
        // eslint-disable-next-line no-console
        console.warn(
          '[batchRerankCandidatesWithLLM]',
          `Validation failed for key "${key}" (slot="${slotName}"), ` +
            `falling back to default ordering. Error: ${schemaErr.message}`
        );
        return [key, candidateList];
      }
    })
  );
};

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
 * @returns {Promise<Types.MappingTermsResults>} TODO
 */
const hybridEmbeddingLlmMap = async (
  mappingTerms,
  slotPermissibleVals,
  slotDescription,
  client,
  topN = 5,
  topK = 20,
  minSimilarity = 0.3,
  contextWeight = 0.2
) => {
  const candidates = await retrieveCandidatesWithEmbeddings(
    mappingTerms,
    slotPermissibleVals,
    slotDescription,
    client,
    topK,
    minSimilarity,
    contextWeight
  );

  const slotName = mappingTerms.slot;
  const rerankedCandidates = await batchRerankCandidatesWithLLM(
    candidates,
    slotName,
    slotDescription,
    client
  );

  return mapBatch(
    (term) => rerankedCandidates[term].slice(0, topN),
    mappingTerms
  );
};

export {
  batchRerankCandidatesWithLLM,
  callLLMWithFixedKeysAndValues,
  flattenCandidates,
  retrieveCandidatesWithEmbeddings,
  zeroShotBatchRerankPerKeyOutputSchema,
  zeroShotBatchRerankPrompt,
};

export default hybridEmbeddingLlmMap;
