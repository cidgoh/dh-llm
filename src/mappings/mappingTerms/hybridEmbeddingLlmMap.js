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

const zeroShotCandidateConfidenceOutputSchema = z.object({
  results: z.array(
    z.object({
      key: z.string(),
      candidate: z.string(),
      confidence: z.number().min(0).max(1),
    })
  ),
});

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
 * @param {Array<{key: string, candidate: string}>} flattenedCandidates - TODO
 * @param {string} slotDescription - TODO
 * @returns {string} TODO
 */
const zeroShotCandidateConfidencePrompt = (
  flattenedCandidates,
  slotDescription
) => `
You are a vocabulary alignment assistant.

The input describes the following type of data:
"${slotDescription}"

Use this description to understand the intended meaning and context of the
input.

You will be given a flat list of objects, where each object represents a single,
independent evaluation task:

- "key" = the input string
- "candidate" = a potential vocabulary mapping for that input

---

Your task:

For each object, assign a confidence score representing how likely it is that
the candidate is the intended normalized value of the input.

---

Important rules:

- Evaluate each object independently.
  - Do NOT compare candidates to each other.
  - Do NOT rank or prioritize across objects.
  - Treat every (key, candidate) pair as a standalone judgment.

- Do NOT filter out any items.
  - Every input object must receive a score.

- Use an absolute scoring scale, not a relative one.
  - A score must reflect the strength of the match on its own,
    NOT in comparison to other candidates.

- Be consistent and deterministic in how you apply the scoring scale.
  - The same (key, candidate) pair should always receive the same score.

---

Scoring guidelines (0 to 1):

- 0.95–1.0 → Exact match or extremely confident normalization
- 0.8–0.94 → Very strong match (case differences, minor typos)
- 0.6–0.79 → Likely match (abbreviations, common aliases)
- 0.4–0.59 → Plausible but uncertain relationship
- 0.1–0.39 → Weak or unlikely relationship
- 0.0–0.09 → No meaningful relationship

---

Scoring expectations:

- Use the full range of scores when appropriate.
- Do NOT collapse scores to only 0 and 1.
- Assign intermediate scores whenever there is any partial or plausible
  relationship.

- Distinguish clearly between:
  - exact matches
  - close matches (typos, casing)
  - abbreviations
  - indirect references (nicknames, descriptions)
  - unrelated values

- If a candidate could reasonably be interpreted as the intended value,
  it should receive a non-zero score.

---

Output format:

- Return valid JSON only.
- Output must be an array of objects.
- Each object must include:
  - "key" (unchanged)
  - "candidate" (unchanged)
  - "confidence" (number between 0 and 1)

---

Input:
${JSON.stringify(flattenedCandidates, null, 2)}

---

Output:
`;

/**
 * TODO
 * @param {string} prompt - TODO
 * @param {object} client - TODO
 * @param {Array<{key: string, candidate: string}>} flattenedCandidates - TODO
 * @returns {Promise<object>} TODO
 */
const zeroShotCandidateConfidenceOpenAICall = async (
  prompt,
  client,
  flattenedCandidates
) => {
  const response = await client.responses.create({
    model: 'gpt-5-mini',
    input: prompt,
    text: {
      format: {
        name: 'llmMapping',
        type: 'json_schema',
        schema: {
          type: 'object',
          properties: {
            results: {
              type: 'array',
              minItems: flattenedCandidates.length,
              maxItems: flattenedCandidates.length,
              items: {
                type: 'object',
                properties: {
                  key: { type: 'string' },
                  candidate: { type: 'string' },
                  confidence: {
                    type: 'number',
                    minimum: 0,
                    maximum: 1,
                  },
                },
                required: ['key', 'candidate', 'confidence'],
                additionalProperties: false,
              },
            },
          },
          required: ['results'],
          additionalProperties: false,
        },
      },
      verbosity: 'low',
    },
  });

  const parsedResponse = JSON.parse(response.output_text);
  const validatedResponse =
    zeroShotCandidateConfidenceOutputSchema.parse(parsedResponse);
  return validatedResponse.results;
};

/**
 * TODO
 * @param {Array<Array<{key: string,
 *                      candidate: string,
 *                      confidence: number}>>} zeroShotConfidenceOutputs - TODO
 * @returns {{string: {string: number}}} TODO
 */
const averageZeroShotConfidenceOutputs = (zeroShotConfidenceOutputs) => {
  // 1. collect all values
  const map = {};
  zeroShotConfidenceOutputs.forEach(({ key, candidate, confidence }) => {
    map[key] ??= {};
    map[key][candidate] ??= [];
    map[key][candidate].push(confidence);
  });

  // 2. average them
  const output = {};
  Object.keys(map).forEach((key) => {
    output[key] = {};
    Object.keys(map[key]).forEach((candidate) => {
      const arr = map[key][candidate];
      output[key][candidate] = arr.reduce((sum, x) => sum + x, 0) / arr.length;
    });
  });

  return output;
};

/**
 * TODO
 * @param {Array<{key: string, candidate: string}>} flattenedCandidates - TODO
 * @param {string} slotName - TODO
 * @param {string} slotDescription - TODO
 * @param {OpenAI} client - TODO
 * @param {number} [batchSize] - TODO
 * @param {number} [samplesPerBatch] - TODO
 * @returns {Promise<object>} - TODO
 */
const zeroShotCandidateConfidenceWithLLM = async (
  flattenedCandidates,
  slotName,
  slotDescription,
  client,
  batchSize = 50,
  samplesPerBatch = 3
) => {
  // eslint-disable-next-line no-console
  console.log(
    '[zeroShotCandidateConfidenceWithLLM]',
    `Calling LLM (model=gpt-5-mini, slot=${slotName})`
  );

  const batchPromises = [];

  for (let i = 0; i < flattenedCandidates.length; i += batchSize) {
    const batch = flattenedCandidates.slice(i, i + batchSize);

    // eslint-disable-next-line no-console
    console.log(
      `[zeroShotCandidateConfidenceWithLLM] (slot=${slotName}) ` +
        `Batch ${i / batchSize + 1} of ` +
        `${Math.ceil(flattenedCandidates.length / batchSize)} ` +
        `(size ${batch.length})`
    );

    const prompt = zeroShotCandidateConfidencePrompt(batch, slotDescription);

    const batchPromise = Promise.all(
      Array.from({ length: samplesPerBatch }, () =>
        zeroShotCandidateConfidenceOpenAICall(prompt, client, batch)
      )
    ).then((results) => results.flat());

    batchPromises.push(batchPromise);
  }

  const allResults = await Promise.all(batchPromises);
  const batches = allResults.flat();

  return averageZeroShotConfidenceOutputs(batches);
};

/**
 * TODO
 * @param {{string: number}} candidateConfidences - TODO
 * @param {number} margin - TODO
 * @param {number} topN - TODO
 * @returns {string[]} TODO
 */
// TODO similar to bucketizeSimilarities; abstract if third occurrence
const bucketSortCandidateConfidences = (candidateConfidences, margin, topN) => {
  const items = Object.entries(candidateConfidences).map(
    ([candidate, confidence]) => ({
      candidate,
      confidence,
    })
  );

  const sorted = items.sort((a, b) => b.confidence - a.confidence);

  let prevConfidence = null;
  const buckets = [];

  sorted.forEach((item) => {
    if (
      prevConfidence === null ||
      Math.abs(prevConfidence - item.confidence) > margin
    ) {
      buckets.push([item]);
      prevConfidence = item.confidence;
    } else {
      buckets[buckets.length - 1].push(item);
    }
  });

  return buckets
    .map((bucket) =>
      bucket.sort((a, b) => a.candidate.localeCompare(b.candidate))
    )
    .flat()
    .slice(0, topN)
    .map(({ candidate }) => candidate);
};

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

/**
 * TODO
 * @param {Types.MappingTerms} mappingTerms - TODO
 * @param {string[]} slotPermissibleVals - TODO
 * @param {string} slotDescription - TODO
 * @param {OpenAI} client - TODO
 * @param {number} [topN] - TODO
 * @param {number} [topK] - TODO
 * @param {number} [minSimilarity] - TODO
 * @param {number} [contextWeight] - TODO
 * @param {number} [bucketMargin] - TODO
 * @returns {Promise<Types.MappingTermsResults>} TODO
 */
const embedLlmMap = async (
  mappingTerms,
  slotPermissibleVals,
  slotDescription,
  client,
  topN = 5,
  topK = 20,
  minSimilarity = 0.3,
  contextWeight = 0.2,
  bucketMargin = 0.1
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
  let candidateConfidences = {};
  try {
    candidateConfidences = await zeroShotCandidateConfidenceWithLLM(
      flattenCandidates(candidates),
      slotName,
      slotDescription,
      client
    );
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(
      `[embedLlmMap] LLM confidence step failed for slot "${slotName}".
      Falling back to embeddings for every term.`,
      err
    );
  }

  return mapBatch((term) => {
    const hasConfidences = Object.prototype.hasOwnProperty.call(
      candidateConfidences,
      term
    );

    const confidences = hasConfidences ? candidateConfidences[term] : null;

    if (!confidences || Object.keys(confidences).length === 0) {
      // eslint-disable-next-line no-console
      console.warn(
        `[embedLlmMap] Falling back to embeddings for term "${term}"`
      );
      return candidates[term].slice(0, topN);
    }

    return bucketSortCandidateConfidences(confidences, bucketMargin, topN);
  }, mappingTerms);
};

export {
  averageZeroShotConfidenceOutputs,
  batchRerankCandidatesWithLLM,
  bucketSortCandidateConfidences,
  callLLMWithFixedKeysAndValues,
  embedLlmMap,
  flattenCandidates,
  retrieveCandidatesWithEmbeddings,
  zeroShotBatchRerankPerKeyOutputSchema,
  zeroShotCandidateConfidenceOpenAICall,
  zeroShotCandidateConfidenceOutputSchema,
  zeroShotCandidateConfidencePrompt,
  zeroShotCandidateConfidenceWithLLM,
  zeroShotBatchRerankPrompt,
};

export default hybridEmbeddingLlmMap;
