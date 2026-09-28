/**
 * Replace punctuation in a string with spaces.
 * Punctuation is identified using the Unicode property general category `P`.
 * @param {string} str - Input string.
 * @returns {string} String with all punctuation replaced with spaces.
 */
export function punctuationToSpace(str) {
  return str.replace(/\p{P}/gu, ' ');
}

/**
 * Normalizes white space in a string:
 * - Removes leading and trailing whitespace
 * - Replaces consecutive whitespace characters with a single space
 * @param {string} str - Input string.
 * @returns {string} String with normalized whitespace.
 */
export const normalizeWhitespace = (str) => str.trim().replace(/\s+/g, ' ');

/**
 * Preprocess a string:
 * - Enforce lowercase
 * - Remove punctuation
 * - Remove extra white space
 * @param {string} str - String to preprocess.
 * @returns {string} Preprocessed {@link str}
 */
const preprocessStr = (str) =>
  normalizeWhitespace(punctuationToSpace(str.toLowerCase()));

export default preprocessStr;
