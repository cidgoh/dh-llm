import z from 'zod';
import Types from '../../types';
// eslint-disable-next-line max-len
import MappingTermsResultsSchema from '../../schemas/mappingTermsResultsSchema.zod';
import createOpenAIClient from '../../lib/openaiClient';

/**
 * TODO
 * @param {Types.MappingTerms} mappingTerms - TODO
 * @param {string[]} slotPermissibleVals - TODO
 * @param {number} [topN] - TODO
 * @param {string} [apiKey] - Optional key, falls back to
 *  `process.env.OPENAI_API_KEY`.
 * @returns {Types.MappingTermsResults} TODO
 * @throws {z.ZodError} Will throw error if output no valid MappingTermsResults
 */
const embeddingCosineSimilarities = (
  mappingTerms,
  slotPermissibleVals,
  // eslint-disable-next-line no-unused-vars
  topN = 3,
  apiKey = process.env.OPENAI_API_KEY
) => {
  // eslint-disable-next-line no-unused-vars
  const client = createOpenAIClient(apiKey);
  return MappingTermsResultsSchema.parse({});
};

export default embeddingCosineSimilarities;
