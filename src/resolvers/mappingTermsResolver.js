import MappingTermsSchema from '../schemas/mappingTermsSchema.zod';

export default class MappingTermsResolver {
  constructor(mappingTerms) {
    this.mappingTerms = MappingTermsSchema.parse(mappingTerms);
    // TODO normalize terms
    // TODO cross-file validation
    // TODO also for permissible vals property
  }
  // TODO normalized exact matching (to get non-fuzzy logic down)
  // TODO fuzzy map
}
