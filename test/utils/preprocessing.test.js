import fc from 'fast-check';
import * as preprocessing from '../../src/utils/preprocessing';

// TODO arbitrary fc vals for each condition, and also combined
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

// TODO other tests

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
