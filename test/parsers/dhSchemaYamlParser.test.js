import fs from 'fs';
import path from 'path';
import fc from 'fast-check';
import { jest } from '@jest/globals';
import yaml from 'js-yaml';
import { arbDHSchemaSchemaFixture } from '../fixtures/sharedFixtures.js';
import parseDHSchemaYaml from '../../src/parsers/dhSchemaYamlParser.js';

afterEach(() => {
  jest.restoreAllMocks();
});

test('Invalid path', () => {
  expect(() =>
    parseDHSchemaYaml('/this/path/definitely/does/not/exist.yaml')
  ).toThrow('Invalid path');
});

test('Invalid DHSchema yaml', () => {
  jest
    .spyOn(fs, 'existsSync')
    .mockReturnValue(yaml.dump('valid yaml but no dh-schema'));
  expect(() => parseDHSchemaYaml('path not parsed due to mocking')).toThrow();
});

test('Valid DHSchema yaml', () => {
  fc.assert(
    fc.property(arbDHSchemaSchemaFixture, (fixture) => {
      jest
        .spyOn(fs, 'readFileSync')
        .mockImplementation(() => yaml.dump(fixture));
      jest.spyOn(fs, 'existsSync').mockReturnValue(true);
      expect(() =>
        parseDHSchemaYaml('path not parsed due to mocking')
      ).not.toThrow();
    })
  );
});

test('Valid DHSchema fixture', () => {
  expect(() =>
    parseDHSchemaYaml(
      path.resolve('test/fixtures/dh-schemas/canada-covid19.yaml')
    )
  ).not.toThrow();
});
