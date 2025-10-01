import MappingTermsSchema from '../schemas/mappingTermsSchema.zod';
import MappingResultsSchema from '../schemas/mappingResultsSchema.zod';
import Types from '../types';
import parsePermissibleVals from '../parsers/permissibleValsParser';

/**
 * Resolves MappingTerms data against DHSchema target vocabularies.
 */
export default class MappingTermsResolver {
  /**
   * Initializes a MappingTerms resolver.
   * @param {Types.MappingTerms} mappingTerms - MappingTerms to resolve.
   * @param {Types.DHSchema} dhSchema - DHSchema containing MappingTerms slot
   *  data to resolve against.
   */
  constructor(mappingTerms, dhSchema) {
    /**
     * MappingTerms to resolve.
     * @type {Types.MappingTerms}
     * @public
     */
    this.mappingTerms = MappingTermsSchema.parse(mappingTerms);
    /**
     * PermissibleVals corresponding to DHSchema associated with
     *  {@link MappingTermsResolver#mappingTerms}.
     * @type {Types.PermissibleVals}
     * @public
     */
    this.permissibleVals = parsePermissibleVals(dhSchema);
    if (!Object.hasOwn(this.permissibleVals, this.mappingTerms.slot)) {
      throw new Error(
        `Slot "${this.mappingTerms.slot}" does not have an any_of pointing ` +
          'to enums in schema'
      );
    }
  }

  /**
   * Returns the permissible values for the specified MappingTerms slot.
   * @returns {string[]} Permissible values.
   */
  getSlotPermissibleValues = () => this.permissibleVals[this.mappingTerms.slot];

  /**
   * Wraps a single-term mapping function so it can process all terms
   * in a {@link Types.MappingTerms} object against a target vocabulary.
   * @param {(term: string, targetVocabulary: any) => any} singleInputTermFn
   *   Function that maps a single input term to the target vocabulary.
   * @returns {(mappingTerms: Types.MappingTerms,
   *   targetVocabulary: any) => Types.MappingResults}
   *   Batch mapping function.
   */
  static mappingTermsBatchWrapper =
    (singleInputTermFn) => (mappingTerms, targetVocabulary) =>
      MappingResultsSchema.parse(
        Object.entries(mappingTerms.terms).map(([category, inputTerms]) => ({
          category,
          results: inputTerms.map((inputTerm) => {
            try {
              const rawOutputTerm = singleInputTermFn(
                inputTerm,
                targetVocabulary
              );
              // If singleInputTermFn returns null/undefined, return inputTerm
              const outputTerm = rawOutputTerm ?? inputTerm;
              return {
                input: inputTerm,
                output: outputTerm,
                transformed: outputTerm !== inputTerm,
              };
            } catch (err) {
              // If singleInputTermFn throws err on failure to map
              return {
                input: inputTerm,
                output: inputTerm,
                transformed: false,
                error: err.message,
              };
            }
          }),
        }))
      );

  /**
   * Maps arbitrary input data against a target vocabulary using a provided
   * mapping function.
   * // TODO will become specific to mappingTerms/slotPermissibleVals
   * @param {*} inputData - Input data to be mapped.
   * @param {*} targetVocabulary - Target vocabulary data.
   * @param {(input: *, target: *) => *} mapperFn - Function that maps the input
   *   data against the target vocabulary.
   * @returns {*} Mapping output.
   */
  static mapTerms = (inputData, targetVocabulary, mapperFn) =>
    mapperFn(inputData, targetVocabulary);
}
