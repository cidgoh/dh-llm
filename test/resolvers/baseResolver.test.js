// eslint-disable-next-line max-classes-per-file
import BaseResolver from '../../src/resolvers/baseResolver';

describe('BaseResolver (abstract class)', () => {
  test('throws if instantiated directly', () => {
    expect(() => new BaseResolver()).toThrow(
      'BaseResolver is abstract and cannot be instantiated directly.'
    );
  });

  test('throws if mapBatch called on subclass without override', () => {
    /**
     * @ignore
     */
    class TestResolver extends BaseResolver {
      /**
       * @ignore
       */
      // eslint-disable-next-line no-useless-constructor
      constructor() {
        super();
      }
    }

    // Create instance bypassing constructor to avoid instantiation error
    const resolver = Object.create(TestResolver.prototype);

    expect(() => resolver.mapBatch(() => {})).toThrow(
      'mapBatch() must be implemented by subclass'
    );
  });

  test('throws if mapTerms is called on a subclass without override', () => {
    /**
     * @ignore
     */
    class TestResolver extends BaseResolver {
      /**
       * @ignore
       */
      // eslint-disable-next-line no-useless-constructor
      constructor() {
        super();
      }
    }

    // Create instance bypassing constructor to avoid instantiation error
    const resolver = Object.create(TestResolver.prototype);

    expect(() => resolver.mapTerms(() => {})).toThrow(
      'mapTerms() must be implemented by subclass'
    );
  });
});
