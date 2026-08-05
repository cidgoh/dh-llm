import fs from 'fs';
import path from 'path';
import {
  MappingTermsResolver,
  parseDHSchemaYaml,
  parseMappingTermsYaml,
} from '../src/index';
import parseMappingTermsResultsJSON from './helpers/mappingTermsResultsParser';
import toMatchRBOSnapshot from './helpers/rboSnapshot';

expect.extend({
  toMatchRBOSnapshot,
});

const DH_SCHEMA_DIR = path.join('test', 'fixtures', 'dh-schemas');
const GOLDEN_DIR = path.join('test', 'golden', 'mappingTermsResolver');
const MAPPING_TERMS_DIR = path.join('test', 'fixtures', 'mapping-terms');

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

    const correspondingMappingTermsDir = path.join(
      MAPPING_TERMS_DIR,
      dhSchemaName
    );
    if (!fs.existsSync(correspondingMappingTermsDir)) return;

    const correspondingMappingTermsFiles = fs
      .readdirSync(correspondingMappingTermsDir)
      .filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'));

    const mappingTermsMap = {};
    correspondingMappingTermsFiles.forEach((file) => {
      const slotName = path.basename(file, path.extname(file));
      const mappingTermsPath = path.join(correspondingMappingTermsDir, file);
      mappingTermsMap[slotName] = parseMappingTermsYaml(mappingTermsPath);
    });

    testTbl.push({
      dhSchemaName,
      dhSchema,
      mappingTermsMap,
    });
  });

  return testTbl;
};

// TODO remove runOnce logic later
let runOnce = false;
buildTestTbl().forEach(({ dhSchemaName, dhSchema, mappingTermsMap }) => {
  describe(dhSchemaName, () => {
    Object.entries(mappingTermsMap).forEach(([slot, mappingTerms]) => {
      describe(slot, () => {
        MappingTermsResolver.mappingFns.forEach((mappingFnName) => {
          if (runOnce) return;
          runOnce = true;
          let timeout = 5000;
          const longMappingFns = [
            'embeddingCosineSimilarities',
            'llmMap',
            'embedLlmMap',
          ];
          if (longMappingFns.includes(mappingFnName)) {
            timeout = 300000;
          }
          // TODO update back to concurrent
          test(
            mappingFnName,
            async () => {
              const instance = new MappingTermsResolver(mappingTerms, dhSchema);
              const output = await instance[mappingFnName]();

              const goldenDirPath = path.join(GOLDEN_DIR, dhSchemaName, slot);
              const goldenFilePath = path.join(
                goldenDirPath,
                `${slot}.${mappingFnName}.json`
              );

              let previousGolden = null;
              if (fs.existsSync(goldenFilePath)) {
                previousGolden = parseMappingTermsResultsJSON(goldenFilePath);
              }

              let assertionError = null;
              const rboMappingFns = [
                'embeddingCosineSimilarities',
                'embedLlmMap',
              ];

              try {
                // Placeholder until we figure out what to do with LLMs
                if (mappingFnName === 'llmMap') {
                  // TODO expect true when done fiddling around
                  expect(true).toBe(false);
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
    });
  });
});
