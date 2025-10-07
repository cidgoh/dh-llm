import MappingTermsSchema from '../schemas/mappingTermsSchema.zod';
// eslint-disable-next-line max-len
import MappingTermsResultsSchema from '../schemas/mappingTermsResultsSchema.zod';
import Types from '../types';
import fuzzyMapFn from '../mappings/singleInputTerm/fuzzyMapping';
// eslint-disable-next-line max-len
import normalizedExactMapFn from '../mappings/singleInputTerm/normalizedExactMapping';
import parsePermissibleVals from '../parsers/permissibleValsParser';

/**
 * Resolves MappingTerms data against DHSchema target vocabularies.
 * Inherits from BaseResolver.
 */
export default class MappingTermsResolver {
  /**
   * Names of mapping functions available for this resolver.
   * @type {string[]}
   */
  static mappingFns = ['normalizedExactMap', 'fuzzyMap'];

  /**
   * Initializes a MappingTerms resolver.
   * @param {Types.MappingTerms} mappingTerms - MappingTerms to resolve.
   * @param {Types.DHSchema} dhSchema - DHSchema containing MappingTerms slot
   *  data to resolve against.
   */
  constructor(mappingTerms, dhSchema) {
    const parsedMappingTerms = MappingTermsSchema.parse(mappingTerms);
    const permissibleVals = parsePermissibleVals(dhSchema);

    /**
     * MappingTerms to resolve.
     * @type {Types.MappingTerms}
     * @public
     */
    this.mappingTerms = parsedMappingTerms;

    /**
     * Permissible values for the current slot.
     * @type {Array|string[]}
     */
    this.slotPermissibleVals = permissibleVals[parsedMappingTerms.slot];

    if (!this.slotPermissibleVals) {
      throw new Error(
        `Slot "${this.mappingTerms.slot}" does not have an any_of pointing ` +
          'to enums in schema'
      );
    }
  }

  /**
   * Maps all terms in `mappingTerms` using a single-term mapping function.
   *
   * Each input term is processed with `singleInputTermFn`, and the result
   * indicates whether it was transformed. Errors are captured per term.
   * @param {(
   *   term: string, targetVocabulary: any, options?: object
   * ) => string} singleInputTermFn
   *   Function that maps a single input term against the target vocabulary.
   *   Receives the mapping terms, the slot permissible values, and optionally
   *   any extra options.
   * @param {object} [options]
   *   Optional named arguments or configuration to forward to the mapper
   *   function.
   * @returns {Types.MappingTermsResults} Mapping results validated against the
   *  schema.
   */
  mapBatch = (singleInputTermFn, options = {}) =>
    MappingTermsResultsSchema.parse(
      Object.entries(this.mappingTerms.terms).map(([category, inputTerms]) => ({
        category,
        results: inputTerms.map((inputTerm) => {
          try {
            const rawOutputTerm = singleInputTermFn(
              inputTerm,
              this.slotPermissibleVals,
              options
            );
            // TODO in future, mappingFn should return array
            // If singleInputTermFn returns null/undefined, return inputTerm
            const outputTerm = rawOutputTerm ?? inputTerm;
            return {
              input: inputTerm,
              output: [outputTerm],
              transformed: outputTerm !== inputTerm,
            };
          } catch (err) {
            // If singleInputTermFn throws err on failure to map
            return {
              input: inputTerm,
              output: [inputTerm],
              transformed: false,
              error: err.message,
            };
          }
        }),
      }))
    );

  /**
   * Call inherited [normalizedExactMap]{@link normalizedExactMapFn} using
   * {@link this.mapBatch}.
   * @returns {Types.MappingTermsResults} Normalized exact matched results.
   */
  normalizedExactMap = () => this.mapBatch(normalizedExactMapFn);

  /**
   * Call inherited [fuzzyMap]{@link fuzzyMapFn} using {@link this.mapBatch}.
   * @returns {Types.MappingTermsResults} Fuzzy matched results.
   */
  fuzzyMap = () => this.mapBatch(fuzzyMapFn);
}
