import MappingTermsResolver from './resolvers/mappingTermsResolver';
import fuzzyMap from './mappings/singleInputTerm/fuzzyMapping';
// eslint-disable-next-line max-len
import normalizedExactMap from './mappings/singleInputTerm/normalizedExactMapping';
import parseDHSchemaYaml from './parsers/dhSchemaYamlParser';
import parseMappingTermsYaml from './parsers/mappingTermsYamlParser';

export {
  MappingTermsResolver,
  fuzzyMap,
  normalizedExactMap,
  parseDHSchemaYaml,
  parseMappingTermsYaml,
};
