// https://gist.github.com/sebleier/554280
const nltkStopWordsSet = new Set([
  'i',
  'me',
  'my',
  'myself',
  'we',
  'our',
  'ours',
  'ourselves',
  'you',
  'your',
  'yours',
  'yourself',
  'yourselves',
  'he',
  'him',
  'his',
  'himself',
  'she',
  'her',
  'hers',
  'herself',
  'it',
  'its',
  'itself',
  'they',
  'them',
  'their',
  'theirs',
  'themselves',
  'what',
  'which',
  'who',
  'whom',
  'this',
  'that',
  'these',
  'those',
  'am',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'have',
  'has',
  'had',
  'having',
  'do',
  'does',
  'did',
  'doing',
  'a',
  'an',
  'the',
  'and',
  'but',
  'if',
  'or',
  'because',
  'as',
  'until',
  'while',
  'of',
  'at',
  'by',
  'for',
  'with',
  'about',
  'against',
  'between',
  'into',
  'through',
  'during',
  'before',
  'after',
  'above',
  'below',
  'to',
  'from',
  'up',
  'down',
  'in',
  'out',
  'on',
  'off',
  'over',
  'under',
  'again',
  'further',
  'then',
  'once',
  'here',
  'there',
  'when',
  'where',
  'why',
  'how',
  'all',
  'any',
  'both',
  'each',
  'few',
  'more',
  'most',
  'other',
  'some',
  'such',
  'no',
  'nor',
  'not',
  'only',
  'own',
  'same',
  'so',
  'than',
  'too',
  'very',
  's',
  't',
  'can',
  'will',
  'just',
  'don',
  'should',
  'now',
]);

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
export function normalizeWhitespace(str) {
  return str.trim().replace(/\s+/g, ' ');
}

/**
 * Removes stop words from a string.
 * TODO where are we getting a collection of stop words from?
 * @param {string} str - Input string.
 * @returns {string} String with all stop words removed.
 */
export function removeStopWords(str) {
  return str
    .split(/\s+/)
    .filter((word) => !nltkStopWordsSet.has(word))
    .join(' ');
}

/**
 * Preprocess a string:
 * - Enforce lowercase
 * - Replace punctuation with spaces
 * - Remove extra white space
 * - Remove stop words
 * @param {string} str - String to preprocess.
 * @returns {string} Preprocessed {@link str}
 */
export function preprocessStr(str) {
  // TODO call built-in js lowercase fn
  // TODO call to fns
  let preprocessedStr = str.toLowerCase();
  preprocessedStr = punctuationToSpace(preprocessedStr);
  preprocessedStr = normalizeWhitespace(preprocessedStr);
  preprocessedStr = removeStopWords(preprocessedStr);
  return preprocessedStr;
}
