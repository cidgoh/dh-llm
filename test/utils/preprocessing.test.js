import fc from 'fast-check';
import * as preprocessing from '../../src/utils/preprocessing.js';
import preprocessStr from '../../src/utils/preprocessing.js';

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

const arbChDigStr = fc.stringMatching(/^[a-zA-Z0-9]+$/);
const arbExtraWhitespacesStr = fc.string({
  unit: fc.constantFrom(' ', '\t', '\n'),
});
const arbPunctuationsStr = fc.string({
  unit: fc.constantFrom(...somePunctuationsSet),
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
    // Spaces between words
    .map((arr) => arr.join(''));
  fc.assert(
    fc.property(arbStr, (str) => {
      let allPunctuationsReplaced = true;
      const preprocessedStr = preprocessing.punctuationToSpace(str);
      if (str.length > 0) {
        for (let i = 0; i < str.length; i += 1) {
          const oldCh = str[i];
          const newCh = preprocessedStr[i];
          if (somePunctuationsSet.has(oldCh)) {
            if (newCh !== ' ') {
              allPunctuationsReplaced = false;
              break;
            }
          } else if (newCh !== oldCh) {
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

test('Combined normalizations', () => {
  const arbStr = fc
    .array(
      fc.oneof(
        arbChDigStr,
        arbExtraWhitespacesStr,
        arbPunctuationsStr,
        fc.array(arbChDigStr).map((arr) => arr.join(' '))
      )
    )
    .map((arr) => arr.join(''));
  fc.assert(
    fc.property(arbStr, (str) => {
      let normalized = true;
      const preprocessedStr = preprocessStr(str);
      if (preprocessedStr.length > 0) {
        if (preprocessedStr[0] === ' ') {
          // Leading white space
          normalized = false;
        } else if (preprocessedStr[preprocessedStr.length - 1] === ' ') {
          // Trailing white space
          normalized = false;
        } else {
          for (let i = 0; i < preprocessedStr.length; i += 1) {
            const ch = preprocessedStr[i];
            if (i > 0) {
              if (ch === ' ' && preprocessedStr[i - 1] === ' ') {
                // Whitespace b/w words
                normalized = false;
                break;
              }
            }
            if (somePunctuationsSet.has(ch)) {
              // Punctuation
              normalized = false;
              break;
            }
          }
        }
      }
      expect(normalized).toBe(true);
    }),
    { verbose: 1 }
  );
});
