import z from 'zod';
import { OpenAI } from 'openai';
import Types from '../../types';
// eslint-disable-next-line max-len
import MappingTermsResultsSchema from '../../schemas/mappingTermsResultsSchema.zod';
import createOpenAIClient from '../../lib/openaiClient';

/**
 * Generate a zero-shot prompt for LLM-based vocabulary mapping.
 * @param {string[]} inputTerms - List of input strings to map.
 * @param {string[]} vocabTerms - List of vocabulary terms to map against.
 * @param {number} [topN] - Number of top matches to request per input term.
 * @returns {string} The prompt to send to the LLM.
 */
const zeroShotPrompt = (inputTerms, vocabTerms, topN = 3) => `
You are a vocabulary alignment assistant.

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
 * @param {number} topN - Maximum number of matches per input term.
 * @param {object} client - LLM client with chat.completions.create method.
 * @returns {Promise<object>} - Parsed and validated JSON output from the LLM.
 */
const callLLM = async (prompt, topN, client) => {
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
            maxItems: topN,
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
 * Each term is mapped to up to `topN` matches returned by the LLM.
 * If no matches are found for a term, it is returned as-is in the output.
 *
 * Schema validation is applied to the LLM output. If some mappings are
 * missing or invalid, those terms will be returned as empty arrays and
 * ultimately mapped to the original term.
 * @param {Types.MappingTerms} mappingTerms - MappingTerms with terms to map.
 * @param {string[]} slotPermissibleVals - A list of valid target strings to
 *  compare the input terms against. Each term will be mapped to the closest
 *  matches in this list. See {@link MappingTermsResolver#slotPermissibleVals}.
 * @param {OpenAI} client - Configured OpenAI client. See
 *  {@link createOpenAIClient}.
 * @param {number} [topN] - Maximum number of top similar values to return
 *  for each term.
 * @returns {Types.MappingTermsResults} Mapping results validated against the
 *  schema.
 * @throws {z.ZodError} Throws if the final results do not conform to the
 *  `MappingTermsResultsSchema`.
 * @throws {Error} May throw if the LLM call fails or returns invalid JSON.
 */
const llmMap = async (mappingTerms, slotPermissibleVals, client, topN = 3) => {
  const allInputTerms = Object.values(mappingTerms.terms).flat();
  const prompt = zeroShotPrompt(allInputTerms, slotPermissibleVals, topN);
  const slotName = mappingTerms.slot;

  // eslint-disable-next-line no-console
  console.log(
    `[llmMap] Calling LLM (model=gpt-5-mini, topN=${topN}, slot=${slotName})`
  );

  const llmResponse = await callLLM(prompt, topN, client);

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

  const results = Object.keys(mappingTerms.terms)
    .sort()
    .map((category) => {
      const categoryInputTerms = mappingTerms.terms[category];

      const categoryResults = categoryInputTerms.map((term) => {
        // TODO time to abstract?
        const topMatches = validatedLLMResponse[term] ?? [];
        const output = topMatches.length > 0 ? topMatches : [term];

        return {
          input: term,
          output,
          transformed: output[0] !== term,
        };
      });

      return { category, results: categoryResults };
    });

  return MappingTermsResultsSchema.parse(results);
};

export { callLLM, llmOutputSchema, zeroShotPrompt };

export default llmMap;
