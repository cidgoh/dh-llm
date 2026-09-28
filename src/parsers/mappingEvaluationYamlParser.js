import fs from 'fs';
import yaml from 'js-yaml';
import MappingEvaluationSchema from '../schemas/mappingEvaluationSchema.zod.js';
import Types from '../types.js';

/**
 * Parses a YAML file into a {@link Types.MappingEvaluation} object.
 * @param {string} path - Filesystem path to the YAML file containing a
 *  MappingEvaluation fixture.
 * @returns {Types.MappingEvaluation} The parsed MappingEvaluation object.
 * @throws {Error} If the file path does not exist or the YAML is invalid.
 */
const parseMappingEvaluationYaml = (path) => {
  if (!fs.existsSync(path)) {
    throw new Error('Invalid path');
  }
  const fileContentsStr = fs.readFileSync(path, 'utf8');
  const parsedYamlObj = yaml.load(fileContentsStr);
  return MappingEvaluationSchema.parse(parsedYamlObj);
};

export default parseMappingEvaluationYaml;
