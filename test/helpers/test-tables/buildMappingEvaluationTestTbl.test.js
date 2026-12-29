import fs from 'fs';
import path from 'path';
import { jest } from '@jest/globals';

jest.unstable_mockModule('../../../src/index.js', () => ({
  parseDHSchemaYaml: jest.fn(),
  parseMappingEvaluationYaml: jest.fn(),
  MappingEvaluationResolver: jest.fn(),
}));

const { parseDHSchemaYaml, parseMappingEvaluationYaml } = await import(
  '../../../src/index.js'
);

const { default: buildMappingEvaluationTestTbl } = await import(
  './buildMappingEvaluationTestTbl.js'
);

describe('buildMappingEvaluationTestTbl', () => {
  const schemaDir = path.join('test', 'fixtures', 'dh-schemas');
  const evaluationDir = path.join('test', 'fixtures', 'mapping-evaluation');

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  test('Builds test table from corresponding fixtures', () => {
    const dhSchema = { slots: { host: {} } };
    const mappingEvaluation = { host: ['human'] };
    const dhSchemaYaml = 'slots:\n  host: {}';
    const mappingEvaluationYaml = 'host:\n  - human';
    jest.spyOn(fs, 'readdirSync').mockImplementation((dir) => {
      if (dir === schemaDir) {
        return ['example.yaml', 'unused.yaml', 'README.md'];
      }
      if (dir === path.join(evaluationDir, 'example')) {
        return ['host.yaml', 'country.yml', 'notes.txt'];
      }
      return [];
    });
    jest
      .spyOn(fs, 'existsSync')
      .mockImplementation((dir) => dir === path.join(evaluationDir, 'example'));
    jest.spyOn(fs, 'readFileSync').mockImplementation((filePath) => {
      if (filePath === path.join(schemaDir, 'example.yaml')) {
        return dhSchemaYaml;
      }
      return mappingEvaluationYaml;
    });
    parseDHSchemaYaml.mockReturnValue(dhSchema);
    parseMappingEvaluationYaml.mockReturnValue(mappingEvaluation);
    expect(buildMappingEvaluationTestTbl()).toEqual([
      {
        dhSchemaName: 'example',
        dhSchema,
        mappingEvaluationMap: {
          host: mappingEvaluation,
          country: mappingEvaluation,
        },
      },
    ]);
    expect(parseDHSchemaYaml).toHaveBeenCalledTimes(1);
    expect(parseDHSchemaYaml).toHaveBeenCalledWith(dhSchemaYaml);
    expect(parseMappingEvaluationYaml).toHaveBeenCalledTimes(2);
    expect(parseMappingEvaluationYaml).toHaveBeenNthCalledWith(
      1,
      mappingEvaluationYaml
    );
    expect(parseMappingEvaluationYaml).toHaveBeenNthCalledWith(
      2,
      mappingEvaluationYaml
    );
  });

  test('Returns empty table when no matching fixture directories exist', () => {
    jest.spyOn(fs, 'readdirSync').mockReturnValue(['example.yaml']);
    jest.spyOn(fs, 'existsSync').mockReturnValue(false);
    expect(buildMappingEvaluationTestTbl()).toEqual([]);
  });

  test('Returns empty table when no YAML schemas exist', () => {
    jest.spyOn(fs, 'readdirSync').mockReturnValue(['README.md']);
    expect(buildMappingEvaluationTestTbl()).toEqual([]);
  });
});
