import z from 'zod';
import { OpenAI } from 'openai';
import Types from '../../types';
import createOpenAIClient from '../../lib/openaiClient';
import mapBatch from './mapBatch';

/**
 * Generate a zero-shot prompt for LLM-based vocabulary mapping.
 * @param {string[]} inputTerms - List of input strings to map.
 * @param {string[]} vocabTerms - List of vocabulary terms to map against.
 * @param {string} slotDescription
 *  See {@link MappingTermsResolver#slotDescription}.
 * @param {number} [topN] - Number of top matches to request per input term.
 * @returns {string} The prompt to send to the LLM.
 */
const zeroShotPrompt = (inputTerms, vocabTerms, slotDescription, topN = 3) => `
You are a vocabulary alignment assistant.

The input strings represent the following type of data:
"${slotDescription}"

Use this description to better understand the intended meaning and context
of each input string when selecting relevant vocabulary terms.

For each input string, select the most semantically relevant terms from the
target vocabulary. Return up to ${topN} results per input—not necessarily
exactly ${topN}. Only include terms with clear and meaningful semantic
relevance. If more than ${topN} terms are relevant, include only the best
${topN}.

Rank the selected results deterministically:

1. First, order by semantic relevance (most relevant first).
2. If two or more terms are similarly relevant, uncertain, or effectively tied,
   treat them as a relevance bucket and sort alphabetically (A–Z).
3. Always apply these deterministic tie-break rules so repeated runs
   produce identical output for identical inputs.

Formatting requirements:
- Return valid JSON only.
- Each key must be an input string.
- Each value must be an array of strings (the selected vocabulary terms).
- All returned terms must come from the target vocabulary exactly as written.
- If no relevant terms exist, return an empty array.

Input strings:
${JSON.stringify(inputTerms, null, 2)}

Target vocabulary:
${JSON.stringify(vocabTerms, null, 2)}

Output:
`;

/**
 * Calls the LLM with a prompt and enforces JSON schema for top-N mappings.
 * @param {string} prompt - The prompt to send to the LLM.
 * @param {object} client - LLM client with chat.completions.create method.
 * @param {number} [topN] - Maximum number of matches per input term.
 * @returns {Promise<object>} - Parsed and validated JSON output from the LLM.
 */
// TODO used elsewhere in another file; pull out of file if used a third time
const callLLM = async (prompt, client, topN) => {
  const response = await client.responses.create({
    model: 'gpt-5-mini',
    input: prompt,
    text: {
      format: {
        name: 'llmMapping',
        type: 'json_schema',
        schema: {
          type: 'object',
          properties: {},
          additionalProperties: {
            type: 'array',
            items: { type: 'string' },
            minItems: 0,
            ...(topN !== undefined ? { maxItems: topN } : {}),
          },
        },
      },
      verbosity: 'low',
    },
  });

  return JSON.parse(response.output_text);
};

/**
 * Generates a Zod schema for validating LLM output for vocabulary mapping.
 *
 * The schema expects an object where each key is an input string from
 * `inputTerms`, and each value is an array of strings representing the top-N
 * matches selected from a target vocabulary. Each array is constrained to
 * maximum length of `topN`.
 * @param {string[]} inputTerms
 * List of input strings that will be mapped by the LLM.
 * @param {number} topN
 * Maximum number of top matches expected per input string.
 * @returns {z.ZodObject}
 * A Zod object schema for validating LLM output.
 */
const llmOutputSchema = (inputTerms, topN) =>
  z.strictObject(
    Object.fromEntries(
      inputTerms.map((inputTerm) => [inputTerm, z.array(z.string()).max(topN)])
    )
  );

/**
 * Maps input terms from `mappingTerms` to the most semantically relevant
 * terms in `slotPermissibleVals` using a zero-shot LLM prompt.
 *
 * The LLM is prompted once with all input terms and returns up to topN
 * matches per term. Schema validation is applied to ensure that each term
 * maps to an array of strings of length ≤ topN. If a term is missing or
 * invalid in the LLM response, it is treated as having no matches.
 *
 * All results are processed through [`mapBatch`]{@link mapBatch}.
 * @param {Types.MappingTerms} mappingTerms - MappingTerms with terms to map.
 * @param {string[]} slotPermissibleVals - A list of valid target strings to
 *  compare the input terms against. Each term will be mapped to the closest
 *  matches in this list. See {@link MappingTermsResolver#slotPermissibleVals}.
 * @param {string} slotDescription
 *  See {@link MappingTermsResolver#slotDescription}.
 * @param {OpenAI} client - Configured OpenAI client. See
 *  {@link createOpenAIClient}.
 * @param {number} [topN] - Maximum number of top similar values to return
 *  for each term.
 * @returns {Promise<Types.MappingTermsResults>} Mapping results validated
 *  against the schema.
 * @throws {z.ZodError} Throws if the final results do not conform to the
 *  `MappingTermsResultsSchema`.
 * @throws {Error} May throw if the LLM call fails or returns invalid JSON.
 */
const llmMap = async (
  mappingTerms,
  slotPermissibleVals,
  slotDescription,
  client,
  topN = 3
) => {
  const allInputTerms = Object.values(mappingTerms.terms).flat();
  const prompt = zeroShotPrompt(
    allInputTerms,
    slotPermissibleVals,
    slotDescription,
    topN
  );
  const slotName = mappingTerms.slot;

  // eslint-disable-next-line no-console
  console.log(
    `[llmMap] Calling LLM (model=gpt-5-mini, topN=${topN}, slot=${slotName})`
  );

  const llmResponse = await callLLM(prompt, client, topN);

  let validatedLLMResponse;
  try {
    validatedLLMResponse = llmOutputSchema(allInputTerms, topN).parse(
      llmResponse
    );
  } catch (schemaErr) {
    // eslint-disable-next-line no-console
    console.warn(
      `[llmMap] Schema validation failed for slot "${slotName}",` +
        `returning [] for missing mappings. Error: ${schemaErr.message}`
    );
    validatedLLMResponse = Object.fromEntries(
      allInputTerms.map((term) => [
        term,
        Array.isArray(llmResponse[term])
          ? llmResponse[term].slice(0, topN)
          : [],
      ])
    );
  }

  return mapBatch((term) => validatedLLMResponse[term], mappingTerms);
};

export { callLLM, llmOutputSchema, zeroShotPrompt };

export default llmMap;
