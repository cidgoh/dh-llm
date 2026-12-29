import fs from 'fs';
import path from 'path';
import { jest } from '@jest/globals';

jest.unstable_mockModule('../../../src/index.js', () => ({
  parseDHSchemaYaml: jest.fn(),
  DataHarmonizerSlotResolver: jest.fn(),
}));

jest.unstable_mockModule(
  '../parsers/dataHarmonizerSlotFixtureParser.js',
  () => ({
    default: jest.fn(),
  })
);

const { parseDHSchemaYaml } = await import('../../../src/index.js');
const { default: parseDataHarmonizerSlotFixtureYaml } = await import(
  '../parsers/dataHarmonizerSlotFixtureParser.js'
);
const { default: buildDataHarmonizerSlotTestTbl } = await import(
  './buildDataHarmonizerSlotTestTbl.js'
);

describe('buildDataHarmonizerSlotTestTbl', () => {
  const schemaDir = path.join('test', 'fixtures', 'dh-schemas');
  const fixtureDir = path.join('test', 'fixtures', 'dataharmonizer-slot');

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  test('Builds test table from corresponding fixtures', () => {
    const dhSchema = { slots: { host: {} } };
    const dhSchemaYaml = 'slots:\n  host: {}';
    const hostFixture = {
      slotName: 'host',
      inputVals: ['human', 'chicken'],
    };
    const countryFixture = {
      slotName: 'country',
      inputVals: ['Canada', 'USA'],
    };
    jest.spyOn(fs, 'readdirSync').mockImplementation((dir) => {
      if (dir === schemaDir) {
        return ['example.yaml', 'unused.yaml', 'README.md'];
      }
      if (dir === path.join(fixtureDir, 'example')) {
        return ['host.yaml', 'country.yml', 'notes.txt'];
      }
      return [];
    });
    jest
      .spyOn(fs, 'existsSync')
      .mockImplementation((dir) => dir === path.join(fixtureDir, 'example'));
    jest.spyOn(fs, 'readFileSync').mockReturnValue(dhSchemaYaml);
    parseDHSchemaYaml.mockReturnValue(dhSchema);
    parseDataHarmonizerSlotFixtureYaml
      .mockReturnValueOnce(hostFixture)
      .mockReturnValueOnce(countryFixture);
    expect(buildDataHarmonizerSlotTestTbl()).toEqual([
      {
        dhSchemaName: 'example',
        dhSchema,
        dhSlotFixtureMap: {
          host: hostFixture,
          country: countryFixture,
        },
      },
    ]);
    expect(parseDHSchemaYaml).toHaveBeenCalledTimes(1);
    expect(parseDHSchemaYaml).toHaveBeenCalledWith(dhSchemaYaml);
    expect(parseDataHarmonizerSlotFixtureYaml).toHaveBeenCalledTimes(2);
    expect(parseDataHarmonizerSlotFixtureYaml).toHaveBeenNthCalledWith(
      1,
      path.join(fixtureDir, 'example', 'host.yaml')
    );
    expect(parseDataHarmonizerSlotFixtureYaml).toHaveBeenNthCalledWith(
      2,
      path.join(fixtureDir, 'example', 'country.yml')
    );
  });

  test('Returns empty table when no matching fixture directories exist', () => {
    jest.spyOn(fs, 'readdirSync').mockReturnValue(['example.yaml']);
    jest.spyOn(fs, 'existsSync').mockReturnValue(false);
    expect(buildDataHarmonizerSlotTestTbl()).toEqual([]);
    expect(parseDHSchemaYaml).not.toHaveBeenCalled();
  });

  test('Returns empty table when no YAML schemas exist', () => {
    jest.spyOn(fs, 'readdirSync').mockReturnValue(['README.md']);
    expect(buildDataHarmonizerSlotTestTbl()).toEqual([]);
    expect(parseDHSchemaYaml).not.toHaveBeenCalled();
  });
});
