import pLimit from 'p-limit';
import z from 'zod';
import { OpenAI } from 'openai';
import Types from '../../types.js';
import embeddingCosineSimilarities, {
  computeSimilarities,
  contextualizeEmbeddings,
  embedTerms,
} from './embeddingsCosineSimilarities.js';
import preprocessStr from '../../utils/preprocessStr.js';
import {
  averageTermCandidatePairCollection,
  rankTermCandidateScoresByMargin,
  termCandidatePairsFromTermCandidates,
} from '../../utils/termCandidateScores.js';
import batchItems from '../../utils/batchItems.js';

const { ScoredTermCandidatePairCollection } = Types;

// TODO remove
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
 * Retrieves {@link Types.TermCandidates} for a {@link Types.MappingTerms}
 * mapped against `slotPermissibleVals` using embeddings and cosine similarity.
 *
 * For each input term in `mappingTerms`, the function:
 * 1. Computes embeddings for the term, optionally incorporating
 *   `slotDescription` as context (weighted by `contextWeight`).
 * 2. Computes cosine similarity against all `slotPermissibleVals`.
 * 3. Filters candidates below `minSimilarity`.
 * 4. Returns the top `topK` most similar values.
 * @param {Types.MappingTerms} mappingTerms - MappingTerms input.
 * @param {string[]} slotPermissibleVals - A list of valid target strings to
 * retrieve candidates. Derived from {@link Types.PermissibleVals}.
 * @param {Types.DHSlotDescription} slotDescription - Provides additional
 *  context to the embedding model. Typically, this is the description for
 *  `mappingTerms.slot`.
 * @param {OpenAI} client - Configured OpenAI client.
 * @param {number} [topK] - Maximum number of candidates to return
 *  for each term in the output.
 * @param {number} [minSimilarity] - Minimum similarity score required for a
 *  candidate to be included in the output.
 * @param {number} [contextWeight] - The weight of the `slotDescription` when
 *  combined with the term embeddings. The contribution of the term is
 *  implicitly (1 - contextWeight).
 * @returns {Types.TermCandidates} TermCandidates output.
 * TODO remove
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
 * Generates a zero-shot prompt for assigning confidence scores to
 * {@link Types.TermCandidatePairs TermCandidatePairs}.
 *
 * The generated prompt instructs the LLM to evaluate each term-candidate pair
 * independently and return
 * {@link Types.ScoredTermCandidatePairs ScoredTermCandidatePairs}.
 * @param {Types.TermCandidatePairs} termCandidatePairs
 * `TermCandidatePairs` input.
 * @param {string} fieldDescription
 * Description providing context for interpreting the input terms.
 * @returns {string}
 * Prompt to send to an LLM.
 */
const zeroShotCandidateConfidencePrompt = (
  termCandidatePairs,
  fieldDescription
) => `
You are a vocabulary alignment assistant.

The input describes the following type of data:
"${fieldDescription}"

Use this description to understand the intended meaning and context of the
input.

You will be given a flat list of objects, where each object represents a single,
independent evaluation task:

- "term" = the input string
- "candidate" = a potential vocabulary mapping for that term

---

Your task:

For each object, assign a confidence score representing how likely it is that
the candidate is the intended normalized value of the term.

---

Important rules:

- Evaluate each object independently.
  - Do NOT compare candidates to each other.
  - Do NOT rank or prioritize across objects.
  - Treat every (term, candidate) pair as a standalone judgment.

- Do NOT filter out any items.
  - Every input object must receive a score.

- Use an absolute scoring scale, not a relative one.
  - A score must reflect the strength of the match on its own,
    NOT in comparison to other candidates.

- Be consistent and deterministic in how you apply the scoring scale.
  - The same (term, candidate) pair should always receive the same score.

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
  - "term" (unchanged)
  - "candidate" (unchanged)
  - "score" (number between 0 and 1)

---

Input:
${JSON.stringify(termCandidatePairs, null, 2)}

---

Output:
`;

/**
 * Calls the OpenAI Responses API to generate candidate confidence scores using
 * a prompt from {@link zeroShotCandidateConfidencePrompt}.
 * @param {string} prompt
 * Prompt generated by `zeroShotCandidateConfidencePrompt`.
 * @param {object} client
 * LLM client with a Responses API interface.
 * @param {Types.TermCandidatePairs} termCandidatePairs
 * `TermCandidatePairs` used to generate `prompt`.
 * @returns {Promise<string>}
 * JSON-encoded output text returned by the LLM.
 */
const zeroShotCandidateConfidenceResponsesAPICall = async (
  prompt,
  client,
  termCandidatePairs
) => {
  const response = await client.responses.create({
    model: 'gpt-5-mini',
    input: prompt,
    text: {
      format: {
        name: 'zeroShotCandidateConfidenceResponsesAPICall',
        type: 'json_schema',
        schema: {
          type: 'object',
          properties: {
            results: {
              type: 'array',
              minItems: termCandidatePairs.length,
              maxItems: termCandidatePairs.length,
              items: {
                type: 'object',
                properties: {
                  term: { type: 'string' },
                  candidate: { type: 'string' },
                  score: {
                    type: 'number',
                    minimum: 0,
                    maximum: 1,
                  },
                },
                required: ['term', 'candidate', 'score'],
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

  return response.output_text;
};

/**
 * Parses and validates output text returned by
 * {@link zeroShotCandidateConfidenceResponsesAPICall}.
 * @param {string} outputText
 * JSON-encoded output text returned by
 * {@link zeroShotCandidateConfidenceResponsesAPICall}.
 * @returns {Types.ScoredTermCandidatePairs}
 * Parsed and validated `ScoredTermCandidatePairs`.
 * @throws {SyntaxError}
 * If `outputText` is not valid JSON.
 * @throws {z.ZodError}
 * If the parsed output does not satisfy the expected `ScoredTermCandidatePairs`
 * shape.
 */
const parseZeroShotCandidateConfidenceOutput = (outputText) =>
  z
    .object({
      results: z.array(
        z.object({
          term: z.string(),
          candidate: z.string(),
          score: z.number().min(0).max(1),
        })
      ),
    })
    .parse(JSON.parse(outputText)).results;

/**
 * Generates
 * {@link ScoredTermCandidatePairCollection ScoredTermCandidatePairCollection}
 * from batches of {@link Types.TermCandidatePairs TermCandidatePairs}.
 *
 * For each batch, a prompt is generated using
 * {@link zeroShotCandidateConfidencePrompt}, then
 * {@link zeroShotCandidateConfidenceResponsesAPICall} is invoked
 * `samplesPerBatch` times.
 *
 * Calls across batches and samples are limited to `concurrency`
 * concurrent requests, and each response is parsed using
 * {@link parseZeroShotCandidateConfidenceOutput}.
 * @param {Types.TermCandidatePairCollection} batches
 * `TermCandidatePairCollection` input, containing term-candidate pairs divided
 * into sequential batches.
 * @param {string} fieldDescription
 * Description providing context for interpreting the terms and candidates in
 * `batches`.
 * @param {object} client
 * LLM client with a Responses API interface.
 * @param {number} samplesPerBatch
 * Number of repeated LLM calls to make for each batch.
 * @param {number} concurrency
 * Maximum number of concurrent LLM calls.
 * @returns {Promise<ScoredTermCandidatePairCollection>}
 * `ScoredTermCandidatePairCollection` across all batches and samples.
 */
const generateScoredTermCandidatePairCollectionByBatch = async (
  batches,
  fieldDescription,
  client,
  samplesPerBatch,
  concurrency
) => {
  const limit = pLimit(concurrency);

  const llmCalls = batches.flatMap((batch, batchIndex) => {
    const prompt = zeroShotCandidateConfidencePrompt(batch, fieldDescription);

    return Array.from({ length: samplesPerBatch }, (_, sampleIndex) =>
      limit(async () => {
        // eslint-disable-next-line no-console
        console.log(
          `[generateScoredTermCandidatePairCollectionByBatch] ` +
            `Batch ${batchIndex + 1} of ${batches.length}, ` +
            `sample ${sampleIndex + 1} of ${samplesPerBatch} ` +
            `(size ${batch.length})`
        );

        const outputText = await zeroShotCandidateConfidenceResponsesAPICall(
          prompt,
          client,
          batch
        );

        return parseZeroShotCandidateConfidenceOutput(outputText);
      })
    );
  });

  return Promise.all(llmCalls);
};

/**
 * Convert a list of {@link Types.ScoredTermCandidatePair} arrays into an
 * {@link Types.AggregatedTermCandidateScores}.
 * @param {Types.ScoredTermCandidatePair[][]} zeroShotConfidenceOutputs
 *  List of ScoredTermCandidatePairs arrays across multiple runs.
 * @returns {Types.AggregatedTermCandidateScores}
 *  AggregatedTermCandidateScores output.
 */
// TODO remove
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
 * Orchestration function responsible for eventually converting
 * a list of {@link Types.TermCandidatePair} values into a
 * {@link Types.AggregatedTermCandidateScores} object.
 *
 * The function processes the input list as follows:
 * 1. Split the input into batches of size `batchSize`.
 * 2. For each batch, construct a prompt using
 *    {@link zeroShotCandidateConfidencePrompt}.
 * 3. Invoke {@link zeroShotCandidateConfidenceResponsesAPICall}
 *    `samplesPerBatch` times per batch.
 * 4. Aggregate batches and run {@link averageZeroShotConfidenceOutputs}.
 * @param {Types.TermCandidatePair[]} flattenedCandidates
 *  TermCandidatePair input
 * @param {string} slotName
 *  Typically, a MappingTerms slot name relevant to `flattenedCandidates`.
 *  Mainly used for logging.
 * @param {Types.DHSlotDescription} slotDescription
 *  A DHSlotDescription string. Typically, this would correspond to `slotName`.
 * @param {OpenAI} client - Configured OpenAI client.
 * @param {number} [batchSize] - Number of pairs scored per batch.
 * @param {number} [samplesPerBatch] - Number of repeated LLM calls per batch.
 * @param {number} [concurrency] - Max number of concurrent LLM calls across all
 *  batches at any given time.
 * @returns {Promise<Types.AggregatedTermCandidateScores>}
 *  AggregatedTermCandidateScores output.
 */
// TODO remove
const zeroShotCandidateConfidenceWithLLM = async (
  flattenedCandidates,
  slotName,
  slotDescription,
  client,
  batchSize = 50,
  samplesPerBatch = 3,
  concurrency = 15
) => {
  // eslint-disable-next-line no-console
  console.log(
    '[zeroShotCandidateConfidenceWithLLM]',
    `Calling LLM (model=gpt-5-mini, slot=${slotName})`
  );

  const limit = pLimit(concurrency);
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
        limit(() =>
          zeroShotCandidateConfidenceResponsesAPICall(prompt, client, batch)
        )
      )
    ).then((results) => results.flat());

    batchPromises.push(batchPromise);
  }

  const allResults = await Promise.all(batchPromises);
  const batches = allResults.flat();

  return averageZeroShotConfidenceOutputs(batches);
};

/**
 * Groups {@link Types.AggregatedTermCandidateScores} into buckets based on a
 * given margin and returns the `topN` values in descending order of confidence.
 * Items within the same bucket are sorted lexicographically by their key.
 *
 * This function is useful when you want to treat values with very similar
 * confidences as equivalent and ensure deterministic ordering within those
 * groups.
 * @param {Types.AggregatedTermCandidateScores} candidateConfidences
 *  AggregatedTermCandidateScores input.
 * @param {number} margin - Maximum allowed difference between confidences for
 *  values to be considered in the same bucket.
 * @param {number} topN - Maximum number of top results to return.
 * @returns {string[]}
 *  Array of `candidateConfidences` keys corresponding to the `topN` results,
 *  bucketed by margin and sorted lexicographically within buckets.
 */
// TODO remove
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
 * Transforms a {@link Types.MappingRequest MappingRequest} into a
 * {@link Types.MappingResult MappingResult} using embedding-based candidate
 * retrieval and LLM confidence scoring.
 *
 * For each input term, embedding cosine similarity is used to retrieve up to
 * `topK` candidate target terms. Input embeddings are contextualized using
 * `fieldDescription` and `contextWeight`, and candidates with similarity
 * scores below `minSimilarity` are excluded.
 *
 * Retrieved term-candidate pairs are processed in batches. For each batch,
 * the LLM assigns confidence scores across multiple samples. Scores for
 * repeated term-candidate pairs are averaged, then ranked using
 * `confidenceGroupMargin` to produce the final candidates for each input
 * term.
 *
 * A maximum of `topN` candidate target terms is returned for each input term.
 * @param {Types.MappingRequest} mappingRequest
 * `MappingRequest` input.
 * @param {object} client
 * Configured OpenAI client.
 * @param {object} [options]
 * Mapping options.
 * @param {number} [options.topN]
 * Maximum number of candidate mappings to return per input term after final
 * ranking.
 * @param {number} [options.topK]
 * Maximum number of candidate mappings passed from embedding retrieval to LLM
 * confidence scoring per input term.
 * @param {number} [options.minSimilarity]
 * Minimum similarity score required for a target term to remain a mapping
 * candidate during embedding retrieval.
 * @param {number} [options.contextWeight]
 * Weight applied to the `fieldDescription` embedding by
 * {@link contextualizeEmbeddings}. The input-term embedding receives the
 * complementary weight (1 - contextWeight).
 * @param {number} [options.confidenceGroupMargin]
 * Margin used by {@link rankTermCandidateScoresByMargin} to group candidates
 * with similar averaged LLM confidence scores before final ranking.
 * @param {number} [options.batchSize]
 * Maximum number of term-candidate pairs included in each LLM request.
 * @param {number} [options.samplesPerBatch]
 * Number of repeated LLM calls to make for each batch.
 * @param {number} [options.concurrency]
 * Maximum number of concurrent LLM calls.
 * @returns {Promise<Types.MappingResult>}
 * `MappingResult` output.
 */
const embedLlmMap = async (
  mappingRequest,
  client,
  {
    topN = 5,
    topK = 20,
    minSimilarity = 0.5,
    contextWeight = 0.2,
    confidenceGroupMargin = 0.1,
    batchSize = 50,
    samplesPerBatch = 3,
    concurrency = 15,
  } = {}
) => {
  const { fieldName, fieldDescription, inputTerms } = mappingRequest;

  // eslint-disable-next-line no-console
  console.log(`[embedLlmMap] Mapping terms from ${fieldName}`);

  if (inputTerms.length === 0) return {};

  const embeddingTermCandidates = await embeddingCosineSimilarities(
    mappingRequest,
    client,
    { topN: topK, groupMargin: 0, minSimilarity, contextWeight }
  );

  const embeddingTermCandidatePairs = termCandidatePairsFromTermCandidates(
    embeddingTermCandidates
  );

  const batches = batchItems(embeddingTermCandidatePairs, batchSize);

  const scoredTermCandidatePairCollection =
    await generateScoredTermCandidatePairCollectionByBatch(
      batches,
      fieldDescription,
      client,
      samplesPerBatch,
      concurrency
    );

  const averagedTermCandidateScores = averageTermCandidatePairCollection(
    scoredTermCandidatePairCollection
  );

  // `TermCandidates` is currently identical to `MappingResult`
  return {
    // `termCandidatePairsFromTermCandidates` filters out terms w/ no candidates
    ...Object.fromEntries(inputTerms.map((term) => [term, []])),
    ...rankTermCandidateScoresByMargin(
      averagedTermCandidateScores,
      confidenceGroupMargin,
      topN
    ),
  };
};

export {
  averageZeroShotConfidenceOutputs,
  bucketSortCandidateConfidences,
  generateScoredTermCandidatePairCollectionByBatch,
  parseZeroShotCandidateConfidenceOutput,
  retrieveCandidatesWithEmbeddings,
  zeroShotCandidateConfidenceResponsesAPICall,
  zeroShotCandidateConfidenceOutputSchema,
  zeroShotCandidateConfidencePrompt,
  zeroShotCandidateConfidenceWithLLM,
};

export default embedLlmMap;
