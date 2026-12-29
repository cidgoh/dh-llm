import yaml from 'js-yaml';
import DHSchemaSchema from '../schemas/dhSchemaSchema.zod.js';
import Types from '../types.js';

/**
 * Parses YAML content into a {@link Types.DHSchema DHSchema} object.
 * @param {string} yamlContent
 * YAML content representing a {@link Types.DHSchema DHSchema} object.
 * @returns {Types.DHSchema}
 * The parsed and validated {@link Types.DHSchema DHSchema} object.
 * @throws {Error}
 * If the YAML content is invalid or does not conform to the
 * {@link Types.DHSchema DHSchema} schema.
 */
const parseDHSchemaYaml = (yamlContent) => {
  const parsedYamlObj = yaml.load(yamlContent);
  return DHSchemaSchema.parse(parsedYamlObj);
};

export default parseDHSchemaYaml;
