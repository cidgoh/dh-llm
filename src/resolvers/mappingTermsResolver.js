import MappingTermsSchema from '../schemas/mappingTermsSchema.zod';
import Types from '../types';
// eslint-disable-next-line max-len
import embeddingCosineSimilarities from '../mappings/mappingTerms/embeddingsCosineSimilarities';
import fuzzyMapFn from '../mappings/singleInputTerm/fuzzyMapping';
import mapBatch from '../mappings/mappingTerms/mapBatch';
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
     * Permissible values for the slot referenced by {@link this.mappingTerms}.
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
   * Call inherited [normalizedExactMap]{@link normalizedExactMapFn} using
   * {@link mapBatch}. Closure provides additional variables.
   * @returns {Types.MappingTermsResults} Normalized exact matched results.
   */
  normalizedExactMap = () =>
    mapBatch(
      (inputTerm) => [
        normalizedExactMapFn(inputTerm, this.slotPermissibleVals),
      ],
      this.mappingTerms
    );

  /**
   * Call inherited [fuzzyMap]{@link fuzzyMapFn} using {@link mapBatch}. Closure
   * provides additional variables.
   * @param {number} [topN] See {@link fuzzyMapFn} `topN` parameter.
   * @returns {Types.MappingTermsResults} Fuzzy matched results.
   */
  fuzzyMap = (topN = 5) =>
    mapBatch(
      (inputTerm) => fuzzyMapFn(inputTerm, this.slotPermissibleVals, topN),
      this.mappingTerms
    );

  /**
   * Call inherited
   * [embeddingCosineSimilarities]{@link embeddingCosineSimilarities} using
   * {@link embeddingCosineSimilarities}. Closure provides additional variables.
   * @param {number} [topN]
   *  See {@link embeddingCosineSimilarities} `topN` parameter.
   * @param {string} [apiKey]
   *  See {@link embeddingCosineSimilarities} `apiKey` parameter.
   * @returns {Types.MappingTermsResults}
   *  Embedding cosine similarity mapped results.
   */
  embeddingCosineSimilarities = (
    topN = 5,
    apiKey = process.env.OPENAI_API_KEY
  ) =>
    embeddingCosineSimilarities(
      this.mappingTerms,
      this.slotPermissibleVals,
      topN,
      apiKey
    );
}
