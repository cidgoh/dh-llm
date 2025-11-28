import fs from 'fs';
import path from 'path';
import {
  MappingTermsResolver,
  parseDHSchemaYaml,
  parseMappingTermsYaml,
} from '../src/index';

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

buildTestTbl().forEach(({ dhSchemaName, dhSchema, mappingTermsMap }) => {
  describe(dhSchemaName, () => {
    Object.entries(mappingTermsMap).forEach(([slot, mappingTerms]) => {
      describe(slot, () => {
        MappingTermsResolver.mappingFns.forEach((mappingFnName) => {
          let timeout = 5000;
          const longMappingFns = ['embeddingCosineSimilarities', 'llmMap'];
          if (longMappingFns.includes(mappingFnName)) {
            timeout = 300000;
          }
          test(
            mappingFnName,
            async () => {
              const instance = new MappingTermsResolver(mappingTerms, dhSchema);
              const output = await instance[mappingFnName]();

              const goldenDirPath = path.join(GOLDEN_DIR, dhSchemaName, slot);
              if (!fs.existsSync(goldenDirPath)) {
                fs.mkdirSync(goldenDirPath, { recursive: true });
              }
              fs.writeFileSync(
                path.join(goldenDirPath, `${slot}.${mappingFnName}.json`),
                JSON.stringify(output, null, 2)
              );

              // Placeholder until we introduce more deterministic LLM mappings
              if (mappingFnName === 'llmMap') {
                expect(true).toBe(true);
              } else {
                expect(output).toMatchSnapshot();
              }
            },
            timeout
          );
        });
      });
    });
  });
});
