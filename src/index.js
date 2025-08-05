/**
 * Greets a user by name.
 * @param {string} name - Name used in greeting.
 * @returns {string} Prints "Hello, {@link name}!"
 */
export default function helloWorld(name = 'World') {
  return `Hello, ${name}!`;
}
