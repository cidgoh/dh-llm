import fs from 'fs';
import path from 'path';
import {
  parseDHSchemaYaml,
  parseMappingEvaluationYaml,
  MappingEvaluationResolver,
} from '../../../src/index.js';
import Types from '../../../src/types.js';

const DH_SCHEMA_DIR = path.join('test', 'fixtures', 'dh-schemas');
const MAPPING_EVALUATION_DIR = path.join(
  'test',
  'fixtures',
  'mapping-evaluation'
);

/**
 * Builds test parameters for {@link MappingEvaluationResolver} snapshot tests.
 * Matches DH schemas with their corresponding mapping evaluation fixtures.
 * @returns {[{dhSchemaName: string,
 *             dhSchema: Types.DHSchema,
 *             mappingEvaluationMap: Record<string, Types.MappingEvaluation>}]}
 * Array of test parameters.
 */
const buildMappingEvaluationTestTbl = () =>
  fs
    .readdirSync(DH_SCHEMA_DIR)
    .filter((file) => /\.ya?ml$/.test(file))
    .map((file) => {
      const dhSchemaName = path.parse(file).name;
      const fixtureDir = path.join(MAPPING_EVALUATION_DIR, dhSchemaName);

      if (!fs.existsSync(fixtureDir)) return null;

      const dhSchema = parseDHSchemaYaml(
        fs.readFileSync(path.join(DH_SCHEMA_DIR, file), 'utf-8')
      );

      const mappingEvaluationMap = Object.fromEntries(
        fs
          .readdirSync(fixtureDir)
          .filter((fixture) => /\.ya?ml$/.test(fixture))
          .map((fixture) => [
            path.parse(fixture).name,
            parseMappingEvaluationYaml(
              fs.readFileSync(path.join(fixtureDir, fixture), 'utf-8')
            ),
          ])
      );

      return { dhSchemaName, dhSchema, mappingEvaluationMap };
    })
    .filter(Boolean);

export default buildMappingEvaluationTestTbl;
