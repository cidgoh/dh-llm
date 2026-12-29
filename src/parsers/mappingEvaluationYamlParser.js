import yaml from 'js-yaml';
import MappingEvaluationSchema from '../schemas/mappingEvaluationSchema.zod.js';
import Types from '../types.js';

/**
 * Parses YAML content into a {@link Types.MappingEvaluation MappingEvaluation}
 * object.
 * @param {string} yamlContent
 * YAML content representing a {@link Types.MappingEvaluation MappingEvaluation}
 * object.
 * @returns {Types.MappingEvaluation}
 * The parsed and validated {@link Types.MappingEvaluation MappingEvaluation}
 * object.
 * @throws {Error}
 * If the YAML content is invalid or does not conform to the
 * {@link Types.MappingEvaluation MappingEvaluation} schema.
 */
const parseMappingEvaluationYaml = (yamlContent) => {
  const parsedYamlObj = yaml.load(yamlContent);
  return MappingEvaluationSchema.parse(parsedYamlObj);
};

export default parseMappingEvaluationYaml;
