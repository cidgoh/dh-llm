import BaseResolver from './baseResolver';
import MappingTermsSchema from '../schemas/mappingTermsSchema.zod';
// eslint-disable-next-line max-len
import MappingTermsResultsSchema from '../schemas/mappingTermsResultsSchema.zod';
import Types from '../types';
import parsePermissibleVals from '../parsers/permissibleValsParser';

/**
 * Resolves MappingTerms data against DHSchema target vocabularies.
 * Inherits from BaseResolver.
 */
export default class MappingTermsResolver extends BaseResolver {
  /**
   * Initializes a MappingTerms resolver.
   * @param {Types.MappingTerms} mappingTerms - MappingTerms to resolve.
   * @param {Types.DHSchema} dhSchema - DHSchema containing MappingTerms slot
   *  data to resolve against.
   */
  constructor(mappingTerms, dhSchema) {
    const parsedMappingTerms = MappingTermsSchema.parse(mappingTerms);
    const permissibleVals = parsePermissibleVals(dhSchema);

    super();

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
   * See {@link BaseResolver#mapBatch}.
   * Adds category grouping, transformation tracking, and error capture.
   * @param {(
   *   term: string, targetVocabulary: any, options?: object
   * ) => string} singleInputTermFn
   *   Function that maps a single input term against the target vocabulary.
   *   Receives the mapping terms, the slot permissible values, and optionally
   *   any extra options.
   * @returns {Types.MappingResults} Mapping results validated against the
   *  schema.
   * @override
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
   * Maps arbitrary input data using a generic mapping function. Allows passing
   * of extra options to the mapper function.
   * @param {(
   *   input: Types.MappingTerms, targetVocabulary: any, options?: object
   * ) => Types.MappingResults} mapperFn
   *   Function that maps the input data against the target vocabulary. Receives
   *   the mapping terms, the slot permissible values, and optionally any extra
   *   options.
   * @param {object} [options]
   *   Optional named arguments or configuration to forward to the mapper
   *   function. Can include any keys your mapper function expects (e.g., debug
   *   flags, prefixes).
   * @returns {*} Mapping output from the mapper function.
   */

  /**
   * See {@link BaseResolver#mapTerms}.
   * @param {(
   *   input: Types.MappingTerms, targetVocabulary: any, options?: object
   * ) => Types.MappingResults} mapperFn
   *   Function that maps the input data against the target vocabulary. Receives
   *   the mapping terms, the slot permissible values, and optionally any extra
   *   options.
   * @returns {Types.MappingResults} Mapping results validated against the
   *  schema.
   * @override
   */
  mapTerms = (mapperFn, options = {}) =>
    mapperFn(this.mappingTerms, this.slotPermissibleVals, options);
}

// TODO need to test passing of options
