import fs from 'fs';
import yaml from 'js-yaml';
import MappingTermsSchema from '../schemas/mappingTermsSchema.zod.js';
import Types from '../types.js';

/**
 * Parses a YAML file into a {@link Types.MappingTerms} object.
 * @param {string} path - Filesystem path to the YAML file containing a
 *  MappingTerms fixture.
 * @returns {Types.MappingTerms} The parsed MappingTerms object.
 * @throws {Error} If the file path does not exist or the YAML is invalid.
 */
const parseMappingTermsYaml = (path) => {
  if (!fs.existsSync(path)) {
    throw new Error('Invalid path');
  }
  const fileContentsStr = fs.readFileSync(path, 'utf8');
  const parsedYamlObj = yaml.load(fileContentsStr);
  return MappingTermsSchema.parse(parsedYamlObj);
};

export default parseMappingTermsYaml;
