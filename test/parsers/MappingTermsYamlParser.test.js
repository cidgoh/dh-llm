import fs from 'fs';
import path from 'path';
import fc from 'fast-check';
import { jest } from '@jest/globals';
import yaml from 'js-yaml';
import { arbMappingTermsFixture } from '../fixtures/sharedFixtures.js';
import parseMappingTermsYaml from '../../src/parsers/mappingTermsYamlParser.js';

afterEach(() => {
  jest.restoreAllMocks();
});

test('Invalid path', () => {
  expect(() =>
    parseMappingTermsYaml('/this/path/definitely/does/not/exist.yaml')
  ).toThrow('Invalid path');
});

test('Invalid MappingTerms yaml', () => {
  jest
    .spyOn(fs, 'readFileSync')
    .mockReturnValue(yaml.dump('valid yaml but no mapping terms'));
  jest.spyOn(fs, 'existsSync').mockReturnValue(true);
  expect(() =>
    parseMappingTermsYaml('path not parsed due to mocking')
  ).toThrow();
});

test('Valid MappingTerms yaml', () => {
  fc.assert(
    fc.property(arbMappingTermsFixture, (fixture) => {
      jest
        .spyOn(fs, 'readFileSync')
        .mockImplementation(() => yaml.dump(fixture));
      jest.spyOn(fs, 'existsSync').mockReturnValue(true);
      expect(() =>
        parseMappingTermsYaml('path not parsed due to mocking')
      ).not.toThrow();
    })
  );
});

test('Valid MappingTerms fixture', () => {
  expect(() =>
    parseMappingTermsYaml(
      path.resolve('test/fixtures/mapping-terms/canada-covid19/organism.yaml')
    )
  ).not.toThrow();
});
