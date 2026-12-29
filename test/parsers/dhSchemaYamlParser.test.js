import fs from 'fs';
import fc from 'fast-check';
import yaml from 'js-yaml';
import { arbDHSchemaSchemaFixture } from '../fixtures/sharedFixtures.js';
import parseDHSchemaYaml from '../../src/parsers/dhSchemaYamlParser.js';

test('Invalid YAML syntax', () => {
  expect(() => parseDHSchemaYaml('key: [unclosed')).toThrow(yaml.YAMLException);
});

test('Invalid DHSchema YAML', () => {
  expect(() =>
    parseDHSchemaYaml(yaml.dump('valid yaml but no dh-schema'))
  ).toThrow();
});

test('Valid DHSchema YAML', () => {
  fc.assert(
    fc.property(arbDHSchemaSchemaFixture, (fixture) => {
      expect(() => parseDHSchemaYaml(yaml.dump(fixture))).not.toThrow();
    })
  );
});

test('Valid DHSchema fixture', () => {
  const yamlContent = fs.readFileSync(
    'test/fixtures/dh-schemas/canada-covid19.yaml',
    'utf8'
  );
  expect(() => parseDHSchemaYaml(yamlContent)).not.toThrow();
});
