import z from 'zod';
import Types from '../../types';
// eslint-disable-next-line max-len
import MappingTermsResultsSchema from '../../schemas/mappingTermsResultsSchema.zod';

/**
 * Generate a zero-shot prompt for LLM-based vocabulary mapping.
 * @param {string[]} inputTerms - List of input strings to map.
 * @param {string[]} vocabTerms - List of vocabulary terms to map against.
 * @param {number} [topN] - Number of top matches to request per input term.
 * @returns {string} The prompt to send to the LLM.
 */
const zeroShotPrompt = (inputTerms, vocabTerms, topN = 3) => `
You are a vocabulary alignment assistant.
For each input string, choose the ${topN} most semantically relevant
terms from the provided target vocabulary.

Always return valid JSON where:
- each key is an input string
- each value is a list of exactly ${topN} terms, ordered by relevance
  (most relevant first)
- all terms must come from the target vocabulary exactly as written
- if no good match exists, return an empty list for that input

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
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'llmMapping',
        schema: {
          type: 'object',
          additionalProperties: {
            type: 'array',
            items: { type: 'string' },
            minItems: 0,
            maxItems: topN,
          },
        },
      },
    },
  });

  return response.output_parsed;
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
 * TODO
 * @returns {Types.MappingTermsResults} Mapping results validated against the
 *  schema.
 * @throws {z.ZodError} Throws if the final results do not conform to the
 *  `MappingTermsResultsSchema`.
 */
const llmMap = () => MappingTermsResultsSchema.parse({});

export { callLLM, llmOutputSchema, zeroShotPrompt };

export default llmMap;
