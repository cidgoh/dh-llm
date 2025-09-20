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

  static batchWrapper = (singleInputTermFn) => (inputTerms, targetVocabulary) =>
    inputTerms.map((inputTerm) =>
      singleInputTermFn(inputTerm, targetVocabulary)
    );

  static mapTerms = (inputTerms, targetVocabulary, mapperFn) =>
    mapperFn(inputTerms, targetVocabulary);
}
