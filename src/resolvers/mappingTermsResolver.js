import MappingTermsSchema from '../schemas/mappingTermsSchema.zod';
import parsePermissibleVals from '../parsers/permissibleValsParser';

export default class MappingTermsResolver {
  constructor(mappingTerms, dhSchema) {
    this.mappingTerms = MappingTermsSchema.parse(mappingTerms);
    this.permissibleVals = parsePermissibleVals(dhSchema);
    // TODO check slot inside permissible vals
  }
  // TODO normalized exact matching (to get non-fuzzy logic down)
  // TODO fuzzy map
}
