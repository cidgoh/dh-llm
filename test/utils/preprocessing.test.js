import fc from 'fast-check';
import * as preprocessing from '../../src/utils/preprocessing';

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

const arbChDigStr = fc.stringMatching(/^[a-zA-Z0-9]+$/);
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
    .array(fc.oneof(arbChDigStr, arbExtraWhitespacesStr))
    .map((arr) => arr.join(''));
  fc.assert(
    fc.property(arbStr, (str) => {
      const preprocessedStr = preprocessing.normalizeWhitespace(str);
      const extraWhitespace = /(^\s)|(\s$)|(\s{2,})/;
      expect(preprocessedStr).not.toMatch(extraWhitespace);
    })
  );
});

test('Replace punctuations with spaces', () => {
  const arbStr = fc
    .array(fc.oneof(arbChDigStr, arbPunctuationsStr))
    .map((arr) => arr.join(''));
  fc.assert(
    fc.property(arbStr, (str) => {
      const preprocessedStr = preprocessing.punctuationToSpace(str);
      const allPunctuationsReplaced = [...str].every((ch, i) => {
        if (somePunctuationsSet.has(ch)) {
          return preprocessedStr[i] === ' ';
        }
        return preprocessedStr[i] === ch;
      });
      expect(allPunctuationsReplaced).toBe(true);
    })
  );
});

test('Remove stop words', () => {
  const arbStr = fc
    .array(fc.oneof(arbChDigStr, arbStopWordsStr))
    .map((arr) => arr.join(''));
  fc.assert(
    fc.property(arbStr, (str) => {
      const preprocessedStr = preprocessing.removeStopWords(str);
      const allStopWordsRemoved = preprocessedStr
        .split(/\s+/)
        .every((word) => !someStopWordsSet.has(word));
      expect(allStopWordsRemoved).toBe(true);
    })
  );
});

test('Combined normalizations', () => {
  const arbStr = fc
    .array(
      fc.oneof(
        arbChDigStr,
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
