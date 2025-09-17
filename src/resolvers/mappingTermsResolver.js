import MappingTermsSchema from '../schemas/mappingTermsSchema.zod';
import { preprocessStr } from '../utils/preprocessing';

export default class MappingTermsResolver {
  constructor(mappingTerms) {
    const parsed = MappingTermsSchema.parse(mappingTerms);
    this.mappingTerms = {
      ...parsed,
      terms: Object.fromEntries(
        Object.entries(parsed.terms).map(([key, arr]) => [
          key,
          arr.map(preprocessStr),
        ])
      ),
    };
    // TODO cross-file validation
    // TODO also for permissible vals property
  }
  // TODO normalized exact matching (to get non-fuzzy logic down)
  // TODO fuzzy map
}
