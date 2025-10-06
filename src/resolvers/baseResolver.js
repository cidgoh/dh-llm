/**
 * Abstract base class for all data input resolvers.
 * Serves as a skeleton/interface that concrete resolvers must implement.
 * @abstract
 */
export default class BaseResolver {
  /**
   * Constructs an instance of a resolver.
   * @throws {Error} Throws error if called directly on the abstract
   *  BaseResolver class.
   */
  constructor() {
    if (this.constructor === BaseResolver) {
      throw new Error(
        'BaseResolver is abstract and cannot be instantiated directly.'
      );
    }
  }

  /**
   * Maps homogenous collections of input terms in batch using a single-term
   * mapping function. Allows passing of extra options to the mapper function.
   * @abstract
   * @param {Function} singleTermFn - Function that maps a single input term to
   *  an output value.
   * @param {object} [options]
   *   Optional named arguments or configuration to forward to the mapper
   *   function.
   * @returns {*} Mapping results; structure defined by subclass
   *  implementation.
   * @throws {Error} If not implemented in subclass.
   */
  // eslint-disable-next-line no-unused-vars,class-methods-use-this
  mapBatch(singleTermFn, options = {}) {
    throw new Error('mapBatch() must be implemented by subclass');
  }

  /**
   * Maps arbitrary structured input data using a generic mapping function.
   * Allows passing of extra options to the mapper function.
   * @abstract
   * @param {Function} mapperFn - Function that maps the input data.
   * @param {object} [options]
   *   Optional named arguments or configuration to forward to the mapper
   *   function.
   * @returns {*} Mapping results; structure defined by subclass
   *  implementation.
   * @throws {Error} If not implemented in subclass.
   */
  // eslint-disable-next-line no-unused-vars,class-methods-use-this
  mapTerms(mapperFn, options = {}) {
    throw new Error('mapTerms() must be implemented by subclass');
  }
}
