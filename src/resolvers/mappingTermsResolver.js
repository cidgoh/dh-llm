import MappingTermsSchema from '../schemas/mappingTermsSchema.zod';
import parsePermissibleVals from '../parsers/permissibleValsParser';

export default class MappingTermsResolver {
  constructor(mappingTerms, dhSchema) {
    this.mappingTerms = MappingTermsSchema.parse(mappingTerms);
    this.permissibleVals = parsePermissibleVals(dhSchema);
    if (
      !Object.prototype.hasOwnProperty.call(
        this.permissibleVals,
        this.mappingTerms.slot
      )
    ) {
      throw new Error(
        `Slot "${this.mappingTerms.slot}" does not have an any_of pointing to enums in schema`
      );
    }
  }
  // TODO normalized exact matching (to get non-fuzzy logic down)
  // TODO fuzzy map
}
