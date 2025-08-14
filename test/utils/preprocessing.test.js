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

describe('Normalize whitespace', () => {
  const arbStr = fc
    .array(fc.oneof(arbChDigStr, arbExtraWhitespacesStr))
    .map((arr) => arr.join(''));

  test('No leading or trailing whitespace', () => {
    fc.assert(
      fc.property(arbStr, (str) => {
        const preprocessedStr = preprocessing.normalizeWhitespace(str);
        let leadingTrailingWhitespace = false;
        if (preprocessedStr.length > 0) {
          if (preprocessedStr[0] === ' ') {
            leadingTrailingWhitespace = true;
          } else if (preprocessedStr[preprocessedStr.length - 1] === ' ') {
            leadingTrailingWhitespace = true;
          }
        }
        expect(leadingTrailingWhitespace).toBe(false);
      })
    );
  });

  test('No extra whitespace between words', () => {
    fc.assert(
      fc.property(arbStr, (str) => {
        let whitespaceBetweenWords = false;
        const preprocessedStr = preprocessing.normalizeWhitespace(str);
        if (preprocessedStr.length > 0) {
          for (let i = 1; i < preprocessedStr.length; i += 1) {
            if (preprocessedStr[i] === ' ' && preprocessedStr[i - 1] === ' ') {
              whitespaceBetweenWords = true;
              break;
            }
          }
        }
        expect(whitespaceBetweenWords).toBe(false);
      })
    );
  });
});

test('Replace punctuations with spaces', () => {
  const arbStr = fc
    .array(fc.oneof(arbChDigStr, arbPunctuationsStr))
    .map((arr) => arr.join(''));
  fc.assert(
    fc.property(arbStr, (str) => {
      let allPunctuationsReplaced = true;
      const preprocessedStr = preprocessing.punctuationToSpace(str);
      if (str.length > 0) {
        for (let i = 1; i < str.length; i += 1) {
          const oldChar = str[i];
          const newChar = preprocessedStr[i];
          if (somePunctuationsSet.has(oldChar)) {
            if (newChar !== ' ') {
              allPunctuationsReplaced = false;
              break;
            }
          } else if (newChar !== oldChar) {
            // Non-punctuations should be unreplaced
            allPunctuationsReplaced = false;
            break;
          }
        }
      }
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
