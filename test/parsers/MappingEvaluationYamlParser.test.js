import fs from 'fs';
import fc from 'fast-check';
import yaml from 'js-yaml';
import { arbMappingEvaluationFixture } from '../fixtures/sharedFixtures.js';
import parseMappingEvaluationYaml from '../../src/parsers/mappingEvaluationYamlParser.js';

test('Invalid YAML syntax', () => {
  expect(() => parseMappingEvaluationYaml('key: [unclosed')).toThrow(
    yaml.YAMLException
  );
});

test('Invalid MappingEvaluation YAML', () => {
  expect(() =>
    parseMappingEvaluationYaml(yaml.dump('valid yaml but no mapping eval'))
  ).toThrow();
});

test('Valid MappingEvaluation yaml', () => {
  fc.assert(
    fc.property(arbMappingEvaluationFixture, (fixture) => {
      expect(() =>
        parseMappingEvaluationYaml(yaml.dump(fixture))
      ).not.toThrow();
    })
  );
});

test('Valid MappingEvaluation fixture', () => {
  const yamlContent = fs.readFileSync(
    'test/fixtures/mapping-evaluation/canada-covid19/organism.yaml',
    'utf8'
  );
  expect(() => parseMappingEvaluationYaml(yamlContent)).not.toThrow();
});
