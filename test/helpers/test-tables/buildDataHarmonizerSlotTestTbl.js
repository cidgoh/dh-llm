import fs from 'fs';
import path from 'path';
import {
  parseDHSchemaYaml,
  DataHarmonizerSlotResolver,
} from '../../../src/index.js';
import Types from '../../../src/types.js';
import parseDataHarmonizerSlotFixtureYaml from '../parsers/dataHarmonizerSlotFixtureParser.js';

const DH_SCHEMA_DIR = path.join('test', 'fixtures', 'dh-schemas');
const DATA_HARMONIZER_SLOT_DIR = path.join(
  'test',
  'fixtures',
  'dataharmonizer-slot'
);

/**
 * Builds test parameters for {@link DataHarmonizerSlotResolver} snapshot tests.
 * Matches DH schemas with their corresponding slot fixtures.
 * @returns {[{dhSchemaName: string,
 *             dhSchema: Types.DHSchema,
 *             dhSlotFixture: {string: {slotName: string,
 *                                      inputVals: string[]}}}]}
 * Array of test parameters.
 * TODO similar to buildMappingEvaluationTestTbl; abstract if third occurrence
 */
const buildDataHarmonizerSlotTestTbl = () =>
  fs
    .readdirSync(DH_SCHEMA_DIR)
    .filter((file) => /\.ya?ml$/.test(file))
    .map((file) => {
      const dhSchemaName = path.parse(file).name;
      const fixtureDir = path.join(DATA_HARMONIZER_SLOT_DIR, dhSchemaName);

      if (!fs.existsSync(fixtureDir)) return null;

      const dhSchema = parseDHSchemaYaml(
        fs.readFileSync(path.join(DH_SCHEMA_DIR, file), 'utf-8')
      );

      const dhSlotFixtureMap = Object.fromEntries(
        fs
          .readdirSync(fixtureDir)
          .filter((fixture) => /\.ya?ml$/.test(fixture))
          .map((fixture) => [
            path.parse(fixture).name,
            parseDataHarmonizerSlotFixtureYaml(path.join(fixtureDir, fixture)),
          ])
      );

      return { dhSchemaName, dhSchema, dhSlotFixtureMap };
    })
    .filter(Boolean);

export default buildDataHarmonizerSlotTestTbl;
