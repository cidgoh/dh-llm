import MappingTermsSchema from '../schemas/mappingTermsSchema.zod';
import parsePermissibleVals from '../parsers/permissibleValsParser';

export default class MappingTermsResolver {
  constructor(mappingTerms, dhSchema) {
    this.mappingTerms = MappingTermsSchema.parse(mappingTerms);
    this.permissibleVals = parsePermissibleVals(dhSchema);
    if (!Object.hasOwn(this.permissibleVals, this.mappingTerms.slot)) {
      throw new Error(
        `Slot "${this.mappingTerms.slot}" does not have an any_of pointing to enums in schema`
      );
    }
  }

  getSlotPermissibleValues = () => this.permissibleVals[this.mappingTerms.slot];
  // TODO mapping fn, calls getSlotValues, preprocessStr on things, then a mapping helper fn
  //      this mapping helper fn can be fuzzyMatch, etc.
  // TODO helper fns can accept single term or terms; class map method takes terms, but we will have batchWrapper fn that you can wrap around single term helper fns to map it across terms
  // TODO normalized exact matching (to get non-fuzzy logic down)
  // TODO fuzzy map
}
