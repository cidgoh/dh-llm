import fs from 'fs';
import path from 'path';
import fc from 'fast-check';
import { jest } from '@jest/globals';
import { arbMappingEvaluationResultFixture } from '../../fixtures/sharedFixtures.js';
import parseMappingEvaluationResultJSON from './mappingEvaluationResultParser.js';

afterEach(() => {
  jest.restoreAllMocks();
});

test('Invalid path', () => {
  expect(() =>
    parseMappingEvaluationResultJSON(
      '/this/path/definitely/does/not/exist.json'
    )
  ).toThrow('Invalid path');
});

test('Invalid MappingEvaluationResult JSON', () => {
  jest
    .spyOn(fs, 'readFileSync')
    .mockReturnValue(
      JSON.parse('["valid JSON but no mapping evaluation result"]')
    );
  jest.spyOn(fs, 'existsSync').mockReturnValue(true);
  expect(() =>
    parseMappingEvaluationResultJSON('path not parsed due to mocking')
  ).toThrow();
});

test('Valid MappingEvaluationResult JSON', () => {
  fc.assert(
    fc.property(arbMappingEvaluationResultFixture, (fixture) => {
      jest
        .spyOn(fs, 'readFileSync')
        .mockImplementation(() => JSON.stringify(fixture));
      jest.spyOn(fs, 'existsSync').mockReturnValue(true);
      expect(() =>
        parseMappingEvaluationResultJSON('path not parsed due to mocking')
      ).not.toThrow();
    })
  );
});

test('Valid MappingEvaluationResult fixture', () => {
  expect(() =>
    parseMappingEvaluationResultJSON(
      path.resolve(
        'test/golden/mappingEvaluationResolver/' +
          'canada-covid19/organism/organism.fuzzyMap.json'
      )
    )
  ).not.toThrow();
});
