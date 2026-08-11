import fs from 'fs';
import MappingTermsResultsSchema from '../../src/schemas/mappingTermsResultsSchema.zod.js';
import Types from '../../src/types.js';

/**
 * Parses a JSON file into a {@link Types.MappingTermsResults} object.
 * @param {string} path - Filesystem path to the JSON file containing a
 *  MappingTermsResults fixture.
 * @returns {Types.MappingTermsResults} The parsed MappingTermsResults object.
 * @throws {Error} If the file path does not exist or the JSON is invalid.
 */
const parseMappingTermsResultsJSON = (path) => {
  if (!fs.existsSync(path)) {
    throw new Error('Invalid path');
  }
  const fileContentsStr = fs.readFileSync(path, 'utf8');
  const parsedJsonObj = JSON.parse(fileContentsStr);
  return MappingTermsResultsSchema.parse(parsedJsonObj);
};

export default parseMappingTermsResultsJSON;
