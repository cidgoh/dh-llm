import fs from 'fs';
import path from 'path';
import fc from 'fast-check';
import { jest } from '@jest/globals';
import yaml from 'js-yaml';
import { arbString } from '../../fixtures/sharedFixtures.js';
import parseDataHarmonizerSlotFixtureYaml from './dataHarmonizerSlotFixtureParser.js';

afterEach(() => {
  jest.restoreAllMocks();
});

test('Invalid path', () => {
  expect(() =>
    parseDataHarmonizerSlotFixtureYaml(
      '/this/path/definitely/does/not/exist.yaml'
    )
  ).toThrow('Invalid path');
});

test('Invalid DataHarmonizerSlotFixture yaml', () => {
  jest
    .spyOn(fs, 'existsSync')
    .mockReturnValue(yaml.dump('valid yaml but no dh-schema'));
  expect(() =>
    parseDataHarmonizerSlotFixtureYaml('path not parsed due to mocking')
  ).toThrow();
});

test('Valid DataHarmonizerSlotFixture yaml', () => {
  const arbFixture = fc.record({
    slotName: arbString,
    inputVals: fc.array(arbString),
  });
  fc.assert(
    fc.property(arbFixture, (fixture) => {
      jest
        .spyOn(fs, 'readFileSync')
        .mockImplementation(() => yaml.dump(fixture));
      jest.spyOn(fs, 'existsSync').mockReturnValue(true);
      expect(() =>
        parseDataHarmonizerSlotFixtureYaml('path not parsed due to mocking')
      ).not.toThrow();
    })
  );
});

test('Valid DataHarmonizerSlotFixture fixture', () => {
  expect(() =>
    parseDataHarmonizerSlotFixtureYaml(
      path.resolve('test/fixtures/dataharmonizer-slot/grdi/food-product.yaml')
    )
  ).not.toThrow();
});
