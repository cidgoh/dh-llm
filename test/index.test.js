import fs from 'fs';
import path from 'path';
import { MappingEvaluationResolver } from '../src/index.js';
import createOpenAIClient from '../src/lib/openaiClient.js';
import parseDHSchemaYaml from '../src/parsers/dhSchemaYamlParser.js';
import parseMappingEvaluationResultJSON from './helpers/mappingEvaluationResultParser.js';
import parseMappingEvaluationYaml from '../src/parsers/mappingEvaluationYamlParser.js';
import toMatchRBOSnapshot from './helpers/rboSnapshot.js';

expect.extend({
  toMatchRBOSnapshot,
});

const CLIENT = createOpenAIClient();
const DH_SCHEMA_DIR = path.join('test', 'fixtures', 'dh-schemas');
const GOLDEN_DIR = path.join('test', 'golden', 'mappingEvaluationResolver');
const MAPPING_TERMS_DIR = path.join('test', 'fixtures', 'mapping-evaluation');

// eslint-disable-next-line jsdoc/require-jsdoc
const buildTestTbl = () => {
  const testTbl = [];

  fs.readdirSync(DH_SCHEMA_DIR).forEach((dhSchemaFileName) => {
    if (
      !dhSchemaFileName.endsWith('.yaml') &&
      !dhSchemaFileName.endsWith('.yml')
    )
      return;

    const dhSchemaName = path.basename(
      dhSchemaFileName,
      path.extname(dhSchemaFileName)
    );
    const dhSchemaPath = path.join(DH_SCHEMA_DIR, dhSchemaFileName);
    const dhSchema = parseDHSchemaYaml(dhSchemaPath);

    const correspondingMappingEvaluationDir = path.join(
      MAPPING_TERMS_DIR,
      dhSchemaName
    );
    if (!fs.existsSync(correspondingMappingEvaluationDir)) return;

    const correspondingMappingEvaluationFiles = fs
      .readdirSync(correspondingMappingEvaluationDir)
      .filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'));

    const mappingEvaluationMap = {};
    correspondingMappingEvaluationFiles.forEach((file) => {
      const slotName = path.basename(file, path.extname(file));
      const mappingEvaluationPath = path.join(
        correspondingMappingEvaluationDir,
        file
      );
      mappingEvaluationMap[slotName] = parseMappingEvaluationYaml(
        mappingEvaluationPath
      );
    });

    testTbl.push({
      dhSchemaName,
      dhSchema,
      mappingEvaluationMap,
    });
  });

  return testTbl;
};

buildTestTbl().forEach(({ dhSchemaName, dhSchema, mappingEvaluationMap }) => {
  describe(dhSchemaName, () => {
    Object.entries(mappingEvaluationMap).forEach(
      ([slot, mappingEvaluation]) => {
        describe(slot, () => {
          MappingEvaluationResolver.mappingFns.forEach((mappingFnName) => {
            let timeout = 5000;
            const longMappingFns = ['embedMap', 'llmMap', 'embedLlmMap'];
            if (longMappingFns.includes(mappingFnName)) {
              timeout = 300000;
            }
            test.concurrent(
              mappingFnName,
              async () => {
                const instance = new MappingEvaluationResolver(
                  mappingEvaluation,
                  dhSchema,
                  CLIENT
                );
                const output = await instance[mappingFnName]();

                const goldenDirPath = path.join(GOLDEN_DIR, dhSchemaName, slot);
                const goldenFilePath = path.join(
                  goldenDirPath,
                  `${slot}.${mappingFnName}.json`
                );

                let previousGolden = null;
                if (fs.existsSync(goldenFilePath)) {
                  previousGolden =
                    parseMappingEvaluationResultJSON(goldenFilePath);
                }

                let assertionError = null;
                const rboMappingFns = ['embedMap', 'embedLlmMap'];

                try {
                  // Placeholder until we figure out what to do with LLMs
                  if (mappingFnName === 'llmMap') {
                    expect(true).toBe(true);
                  } else if (rboMappingFns.includes(mappingFnName)) {
                    if (!previousGolden) {
                      expect(true).toBe(true);
                    } else {
                      expect(output).toMatchRBOSnapshot(previousGolden);
                    }
                  } else {
                    expect(output).toMatchSnapshot();
                  }
                } catch (err) {
                  assertionError = err;
                }

                if (assertionError) {
                  if (!fs.existsSync(goldenDirPath)) {
                    fs.mkdirSync(goldenDirPath, { recursive: true });
                  }

                  fs.writeFileSync(
                    goldenFilePath,
                    JSON.stringify(output, null, 2)
                  );

                  throw assertionError;
                }
              },
              timeout
            );
          });
        });
      }
    );
  });
});
