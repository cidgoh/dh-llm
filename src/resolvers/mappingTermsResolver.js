import MappingTermsSchema from '../schemas/mappingTermsSchema.zod';

export default class MappingTermsResolver {
  constructor(mappingTerms) {
    this.mappingTerms = MappingTermsSchema.parse(mappingTerms);
    this.permissibleVals = {};
    // TODO cross-file validation
    // TODO also for permissible vals property
    // TODO correct path
  }
  // TODO normalized exact matching (to get non-fuzzy logic down)
  // TODO fuzzy map
}
