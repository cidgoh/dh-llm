import fs from 'fs';
import path from 'path';
import fc from 'fast-check';
import { jest } from '@jest/globals';
import { arbMappingTermsResultsFixture } from '../fixtures/sharedFixtures.js';
import parseMappingTermsResultsJSON from './mappingTermsResultsParser.js';

afterEach(() => {
  jest.restoreAllMocks();
});

test('Invalid path', () => {
  expect(() =>
    parseMappingTermsResultsJSON('/this/path/definitely/does/not/exist.json')
  ).toThrow('Invalid path');
});

test('Invalid MappingTermsResults JSON', () => {
  jest
    .spyOn(fs, 'readFileSync')
    .mockReturnValue(JSON.parse('["valid JSON but no mapping terms results"]'));
  jest.spyOn(fs, 'existsSync').mockReturnValue(true);
  expect(() =>
    parseMappingTermsResultsJSON('path not parsed due to mocking')
  ).toThrow();
});

test('Valid MappingTermsResults JSON', () => {
  fc.assert(
    fc.property(arbMappingTermsResultsFixture, (fixture) => {
      jest
        .spyOn(fs, 'readFileSync')
        .mockImplementation(() => JSON.stringify(fixture));
      jest.spyOn(fs, 'existsSync').mockReturnValue(true);
      expect(() =>
        parseMappingTermsResultsJSON('path not parsed due to mocking')
      ).not.toThrow();
    })
  );
});

test('Valid MappingTermsResults fixture', () => {
  expect(() =>
    parseMappingTermsResultsJSON(
      path.resolve(
        'test/golden/mappingTermsResolver/' +
          'canada-covid19/organism/organism.fuzzyMap.json'
      )
    )
  ).not.toThrow();
});
