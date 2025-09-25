import fs from 'fs';
import path from 'path';
import {
  MappingTermsResolver,
  fuzzyMap,
  normalizedExactMap,
  parseDHSchemaYaml,
  parseMappingTermsYaml,
} from '../src/index';

const DH_SCHEMA_DIR = path.join('test', 'fixtures', 'dh-schemas');
const GOLDEN_DIR = path.join('test', 'golden');
const MAPPING_TERMS_DIR = path.join('test', 'fixtures', 'mapping-terms');

const MAPPING_FNS_ARRAY = [normalizedExactMap, fuzzyMap];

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
        const instance = new MappingTermsResolver(mappingTerms, dhSchema);
        MAPPING_FNS_ARRAY.forEach((mappingFn) => {
          test(mappingFn.name, () => {
            const wrappedFn =
              MappingTermsResolver.mappingTermsBatchWrapper(mappingFn);
            const output = wrappedFn(
              instance.mappingTerms,
              instance.getSlotPermissibleValues()
            );

            const goldenDirPath = path.join(GOLDEN_DIR, dhSchemaName, slot);
            if (!fs.existsSync(goldenDirPath)) {
              fs.mkdirSync(goldenDirPath, { recursive: true });
            }
            fs.writeFileSync(
              path.join(goldenDirPath, `${slot}.${mappingFn.name}.json`),
              JSON.stringify(output, null, 2)
            );

            expect(output).toMatchSnapshot();
          });
        });
      });
    });
  });
});
