import fs from 'fs';
import MappingEvaluationResultSchema from '../../../src/schemas/mappingEvaluationResultSchema.zod.js';
import Types from '../../../src/types.js';

/**
 * Parses a JSON file into a {@link Types.MappingEvaluationResult} object.
 * @param {string} path
 * Filesystem path to the JSON file containing a MappingEvaluationResult
 * fixture.
 * @returns {Types.MappingEvaluationResult}
 * The parsed MappingEvaluationResult object.
 * @throws {Error} If the file path does not exist or the JSON is invalid.
 */
const parseMappingEvaluationResultJSON = (path) => {
  if (!fs.existsSync(path)) {
    throw new Error('Invalid path');
  }
  const fileContentsStr = fs.readFileSync(path, 'utf8');
  const parsedJsonObj = JSON.parse(fileContentsStr);
  return MappingEvaluationResultSchema.parse(parsedJsonObj);
};

export default parseMappingEvaluationResultJSON;
