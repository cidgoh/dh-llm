import fs from 'fs';
import path from 'path';
import fc from 'fast-check';
import { jest } from '@jest/globals';
import yaml from 'js-yaml';
import { arbMappingEvaluationFixture } from '../fixtures/sharedFixtures.js';
import parseMappingEvaluationYaml from '../../src/parsers/mappingEvaluationYamlParser.js';

afterEach(() => {
  jest.restoreAllMocks();
});

test('Invalid path', () => {
  expect(() =>
    parseMappingEvaluationYaml('/this/path/definitely/does/not/exist.yaml')
  ).toThrow('Invalid path');
});

test('Invalid MappingEvaluation yaml', () => {
  jest
    .spyOn(fs, 'readFileSync')
    .mockReturnValue(yaml.dump('valid yaml but no mapping evaluation'));
  jest.spyOn(fs, 'existsSync').mockReturnValue(true);
  expect(() =>
    parseMappingEvaluationYaml('path not parsed due to mocking')
  ).toThrow();
});

test('Valid MappingEvaluation yaml', () => {
  fc.assert(
    fc.property(arbMappingEvaluationFixture, (fixture) => {
      jest
        .spyOn(fs, 'readFileSync')
        .mockImplementation(() => yaml.dump(fixture));
      jest.spyOn(fs, 'existsSync').mockReturnValue(true);
      expect(() =>
        parseMappingEvaluationYaml('path not parsed due to mocking')
      ).not.toThrow();
    })
  );
});

test('Valid MappingEvaluation fixture', () => {
  expect(() =>
    parseMappingEvaluationYaml(
      path.resolve(
        'test/fixtures/mapping-evaluation/canada-covid19/organism.yaml'
      )
    )
  ).not.toThrow();
});
