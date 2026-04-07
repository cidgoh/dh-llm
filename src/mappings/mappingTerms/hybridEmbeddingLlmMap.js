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
 * @param {string} slotDescription - TODO
 * @returns {string} TODO
 */
const zeroShotBatchRerankPrompt = (candidates, slotDescription) => `
You are a vocabulary alignment assistant.

The inputs are provided as an object where:
- Each key is an input string.
- Each value is an array of candidate vocabulary terms associated with that
  input.

The input strings represent the following type of data:
"${slotDescription}"

Use this description to better understand the intended meaning and context
of each input string when evaluating its candidates.

For each input string, rerank its candidate terms by semantic relevance to the
input.

- Do NOT add, remove, or replace any candidates.
- Do NOT include the input string itself unless it already exists exactly in the
  candidate list.
- Only reorder the provided candidate terms.
- Return all candidate terms in ranked order, from most to least relevant.

Ranking rules (must be deterministic):

1. Rank primarily by semantic relevance (most relevant first).
2. If two or more terms are similarly relevant or tied, treat them as a group
   and sort them alphabetically (A–Z).
3. Always apply these tie-breaking rules consistently so identical inputs
   produce identical outputs.

Formatting requirements:
- Return valid JSON only.
- Preserve the same keys (input strings).
- Each value must be an array of strings (the reranked candidate terms).
- All returned terms must come from the provided candidate lists exactly as
  written.

Input object:
${JSON.stringify(candidates, null, 2)}

Output:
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
      items: values.map((v) => ({ const: v })),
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
  retrieveCandidatesWithEmbeddings,
  zeroShotBatchRerankPerKeyOutputSchema,
  zeroShotBatchRerankPrompt,
};

export default hybridEmbeddingLlmMap;
