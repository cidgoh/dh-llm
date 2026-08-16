import fs from 'fs';
import yaml from 'js-yaml';
import DHSchemaSchema from '../schemas/dhSchemaSchema.zod.js';
import Types from '../types.js';

/**
 * Parses a YAML file into a {@link Types.DHSchema} object.
 * @param {string} path - Filesystem path to the YAML file containing a
 *  DHSchema.
 * @returns {Types.DHSchema} The parsed DHSchema object.
 * @throws {Error} If the file path does not exist or the YAML is invalid.
 */
const parseDHSchemaYaml = (path) => {
  if (!fs.existsSync(path)) {
    throw new Error('Invalid path');
  }
  const fileContentsStr = fs.readFileSync(path, 'utf8');
  const parsedYamlObj = yaml.load(fileContentsStr);
  return DHSchemaSchema.parse(parsedYamlObj);
};

export default parseDHSchemaYaml;
