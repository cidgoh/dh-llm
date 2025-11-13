import z from 'zod';
import Types from '../../types';
// eslint-disable-next-line max-len
import MappingTermsResultsSchema from '../../schemas/mappingTermsResultsSchema.zod';

/**
 * TODO
 * @returns {string} TODO
 */
const zeroShotPrompt = () => '';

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
