// TODO remove
// TODO this will be where we expose the mapping terms resolver class and mapping fns, and test all the fixtures
import MappingTermsResolver from './resolvers/mappingTermsResolver';
import fuzzyMap from './mappings/fuzzyMapping';
import normalizedExactMap from './mappings/normalizedExactMapping';

export { MappingTermsResolver, fuzzyMap, normalizedExactMap };

/**
 * Greets a user by name. TODO remove fn
 * @param {string} name - Name used in greeting.
 * @returns {string} Prints "Hello, {@link name}!"
 */
export function helloWorld(name = 'World') {
  return `Hello, ${name}!`;
}
