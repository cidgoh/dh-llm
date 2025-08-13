/**
 * Normalizes white space in a string:
 * - Removes leading and trailing whitespace
 * - Replaces consecutive whitespace characters with a single space
 * @param {string} str - Input string.
 * @returns {string} String with normalized whitespace.
 */
export function normalizeWhitespace(str) {
  return str;
}

/**
 * Removes punctuation from a string.
 * Punctuation is identified using the Unicode property general category `P`.
 * @param {string} str - Input string.
 * @returns {string} String with all punctuation removed.
 */
export function removePunctuation(str) {
  return str;
}

/**
 * Removes stop words from a string.
 * TODO where are we getting a collection of stop words from?
 * @param {string} str - Input string.
 * @returns {string} String with all stop words removed.
 */
export function removeStopWords(str) {
  return str;
}

/**
 * Preprocess a string:
 * - Enforce lowercase
 * - Remove extra white space
 * - Remove punctuation
 * - Remove stop words
 * @param {string} str - String to preprocess.
 * @returns {string} Preprocessed {@link str}
 */
export function preprocessStr(str) {
  // TODO call built-in js lowercase fn
  // TODO call to fns
  let preprocessedStr = str.toLowerCase();
  preprocessedStr = normalizeWhitespace(preprocessedStr);
  preprocessedStr = removePunctuation(preprocessedStr);
  preprocessedStr = removeStopWords(preprocessedStr);
  return preprocessedStr;
}
