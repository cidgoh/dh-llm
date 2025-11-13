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
 * TODO
 * @returns {Types.MappingTermsResults} Mapping results validated against the
 *  schema.
 * @throws {z.ZodError} Throws if the final results do not conform to the
 *  `MappingTermsResultsSchema`.
 */
const llmMap = () => MappingTermsResultsSchema.parse({});

export { zeroShotPrompt };

export default llmMap;
