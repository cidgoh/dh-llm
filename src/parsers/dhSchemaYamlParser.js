import fs from 'fs';
import yaml from 'js-yaml';
import DHSchemaSchema from '../schemas/dhSchemaSchema.zod';

const parseDHSchemaYaml = (path) => {
  if (!fs.existsSync(path)) {
    throw new Error('Invalid path');
  }
  const fileContentsStr = fs.readFileSync(path);
  const parsedYamlObj = yaml.load(fileContentsStr);
  return DHSchemaSchema.parse(parsedYamlObj);
};

export default parseDHSchemaYaml;
