// TODO remove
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
