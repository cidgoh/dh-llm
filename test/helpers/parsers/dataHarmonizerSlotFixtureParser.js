import fs from 'fs';
import yaml from 'js-yaml';
import z from 'zod';
import { DataHarmonizerSlotResolver } from '../../../src/index.js';

/**
 * Parses a YAML file containing {@link DataHarmonizerSlotResolver} parameters.
 * @param {string} path
 * Filesystem path to the YAML file.
 * @returns {{slotName: string, inputVals: [string]}}
 * {@link DataHarmonizerSlotResolver} parameters.
 * @throws {Error} If the file path does not exist or the YAML is invalid.
 */
const parseDataHarmonizerSlotFixtureYaml = (path) => {
  if (!fs.existsSync(path)) {
    throw new Error('Invalid path');
  }
  const fileContentsStr = fs.readFileSync(path, 'utf8');
  const parsedYamlObj = yaml.load(fileContentsStr);
  return z
    .object({ slotName: z.string(), inputVals: z.array(z.string()) })
    .parse(parsedYamlObj);
};

export default parseDataHarmonizerSlotFixtureYaml;
