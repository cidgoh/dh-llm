import fc from 'fast-check';
import * as preprocessing from '../../src/utils/preprocessing';

const somePunctuationsArr = [
  '!',
  '"',
  '#',
  '$',
  '%',
  '&',
  "'",
  '(',
  ')',
  '*',
  '+',
  ',',
  '-',
  '.',
  '/',
  ':',
  ';',
  '<',
  '=',
  '>',
  '?',
  '@',
  '[',
  '\\',
  ']',
  '^',
  '_',
  '`',
  '{',
  '|',
  '}',
  '~',
];

const someStopWordsSet = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'but',
  'if',
  'then',
  'on',
  'in',
  'with',
  'at',
  'by',
]);

const arbExtraWhitespacesStr = fc.string({
  unit: fc.constantFrom(' ', '\t', '\n'),
});
const arbPunctuationsStr = fc.string({
  unit: fc.constantFrom(...somePunctuationsArr),
});
const arbStopWordsStr = fc.string({
  unit: fc.constantFrom(...someStopWordsSet),
});

test('Normalize whitespace', () => {
  const arbStr = fc
    .array(fc.oneof(fc.string(), arbExtraWhitespacesStr))
    .map((arr) => arr.join(''));
  fc.assert(
    fc.property(arbStr, (str) => {
      const normalizedStr = str.trim().replace(/\s+/g, ' ');
      expect(preprocessing.normalizeWhitespace(str)).toBe(normalizedStr);
    })
  );
});

test('Remove punctuations', () => {
  const arbStr = fc
    .array(fc.oneof(fc.string(), arbPunctuationsStr))
    .map((arr) => arr.join(''));
  fc.assert(
    fc.property(arbStr, (str) => {
      const normalizedStr = str.replace(/\p{P}/gu, '');
      expect(preprocessing.removePunctuation(str)).toBe(normalizedStr);
    })
  );
});

test('Remove stop words', () => {
  const arbStr = fc
    .array(fc.oneof(fc.string(), arbStopWordsStr))
    .map((arr) => arr.join(''));
  fc.assert(
    fc.property(arbStr, (str) => {
      const normalizedStr = str
        .split(/\s+/)
        .filter((word) => !someStopWordsSet.has(word))
        .join(' ');
      expect(preprocessing.removeStopWords(str)).toBe(normalizedStr);
    })
  );
});

test('Combined normalizations', () => {
  const arbStr = fc
    .array(
      fc.oneof(
        fc.string(),
        arbExtraWhitespacesStr,
        arbPunctuationsStr,
        arbStopWordsStr
      )
    )
    .map((arr) => arr.join(''));
  fc.assert(
    fc.property(arbStr, (str) => {
      const preprocessedStr = str
        .toLowerCase()
        .trim()
        .split(/\s+/)
        .filter((word) => !someStopWordsSet.has(word))
        .join(' ')
        .replace(/\p{P}/gu, '');
      expect(preprocessing.preprocessStr(str)).toBe(preprocessedStr);
    }),
    { verbose: 1 }
  );
});
