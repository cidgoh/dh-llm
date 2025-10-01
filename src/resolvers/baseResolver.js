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
   * Maps input data in batch using a single-term mapping function.
   * Concrete subclasses must implement this method.
   * @abstract
   * @param {Function} singleTermFn - Function that maps a single input term to
   *  an output value.
   * @returns {*} Mapping results; structure defined by subclass
   *  implementation.
   * @throws {Error} If not implemented in subclass.
   */
  // eslint-disable-next-line no-unused-vars,class-methods-use-this
  mapBatch(singleTermFn) {
    throw new Error('mapBatch() must be implemented by subclass');
  }

  /**
   * Maps arbitrary input data using a generic mapping function.
   * Concrete subclasses must implement this method.
   * @abstract
   * @param {Function} mapperFn - Function that maps the input data.
   * @returns {*} Mapping results; structure defined by subclass
   *  implementation.
   * @throws {Error} If not implemented in subclass.
   */
  // eslint-disable-next-line no-unused-vars,class-methods-use-this
  mapTerms(mapperFn) {
    throw new Error('mapTerms() must be implemented by subclass');
  }
}
