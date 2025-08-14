import fc from 'fast-check';
import * as preprocessing from '../../src/utils/preprocessing';

// TODO tests repeat fn--should have a mixture of invalid/valid tests

const somePunctuationsSet = new Set([
  '!',
  '"',
  ',',
  '.',
  ':',
  ';',
  '?',
  '-',
  '(',
  ')',
]);

const someStopWordsSet = new Set([
  'i',
  'me',
  'my',
  'myself',
  'we',
  'our',
  'ours',
  'ourselves',
]);

const arbCharDigitStr = fc.stringMatching(/^[a-zA-Z0-9]+$/);
const arbExtraWhitespacesStr = fc.string({
  unit: fc.constantFrom(' ', '\t', '\n'),
});
const arbPunctuationsStr = fc.string({
  unit: fc.constantFrom(...somePunctuationsSet),
});
const arbStopWordsStr = fc.string({
  unit: fc.constantFrom(...someStopWordsSet),
});

test('Normalize whitespace', () => {
  const arbStr = fc
    .array(fc.oneof(arbCharDigitStr, arbExtraWhitespacesStr))
    .map((arr) => arr.join(''));
  fc.assert(
    fc.property(arbStr, (str) => {
      const normalizedStr = str.trim().split(/\s+/).join(' ');
      expect(preprocessing.normalizeWhitespace(str)).toBe(normalizedStr);
    })
  );
});

test('Replace punctuations with spaces', () => {
  const arbStr = fc
    .array(fc.oneof(arbCharDigitStr, arbPunctuationsStr))
    .map((arr) => arr.join(''));
  fc.assert(
    fc.property(arbStr, (str) => {
      const normalizedStr = str
        .split('')
        .map((char) => (somePunctuationsSet.has(char) ? ' ' : char))
        .join('');
      expect(preprocessing.punctuationToSpace(str)).toBe(normalizedStr);
    })
  );
});

test('Remove stop words', () => {
  const arbStr = fc
    .array(fc.oneof(arbCharDigitStr, arbStopWordsStr))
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
        arbCharDigitStr,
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
        .map((word) => word.replace(/\p{P}/gu, ''))
        .filter((word) => !someStopWordsSet.has(word))
        .join(' ');
      expect(preprocessing.preprocessStr(str)).toBe(preprocessedStr);
    }),
    { verbose: 1 }
  );
});
