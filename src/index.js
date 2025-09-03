// TODO remove
// TODO this will be where we expose the mapping fns, and test will be calling them
// eslint-disable-next-line no-restricted-exports
export { default as fuzzyMatch } from './mappings/fuzzyMatch';

/**
 * Greets a user by name. TODO remove fn
 * @param {string} name - Name used in greeting.
 * @returns {string} Prints "Hello, {@link name}!"
 */
export function helloWorld(name = 'World') {
  return `Hello, ${name}!`;
}
