import fs from 'fs';
import path from 'path';
import fc from 'fast-check';
import {
  MappingTermsResolver,
  fuzzyMap,
  normalizedExactMap,
  parseDHSchemaYaml,
  parseMappingTermsSchemaYaml,
  helloWorld,
} from '../src/index';

const DH_SCHEMA_DIR = path.join('test', 'fixtures', 'dh-schemas');
const GOLDEN_DIR = path.join('test', 'golden');
const MAPPING_TERMS_DIR = path.join('test', 'fixtures', 'mapping-terms');

const MAPPING_FNS_ARRAY = [normalizedExactMap, fuzzyMap];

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
      mappingTermsMap[slotName] = parseMappingTermsSchemaYaml(mappingTermsPath);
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
            const wrappedFn = MappingTermsResolver.batchWrapper(mappingFn);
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
          });
        });
      });
    });
  });
});

// TODO remove
test('helloWorld returns correct greeting', () => {
  expect(helloWorld()).toBe('Hello, World!');
  expect(helloWorld('Ivan')).toBe('Hello, Ivan!');
});

// TODO remove
test('fast-check is working and integrated', () => {
  fc.assert(
    fc.property(fc.integer(), (x) => {
      expect(x + 0).toBe(x);
    })
  );
});

// TODO remove
test('helloWorld output matches snapshot', () => {
  expect(helloWorld('Ivan')).toMatchSnapshot();
});
