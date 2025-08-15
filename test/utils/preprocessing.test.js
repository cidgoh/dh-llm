// import fc from 'fast-check';
// import { jest } from '@jest/globals';
// import * as preprocessing from '../../src/utils/preprocessing';

// const somePunctuationsSet = new Set([
//   '!',
//   '"',
//   ',',
//   '.',
//   ':',
//   ';',
//   '?',
//   '-',
//   '(',
//   ')',
// ]);
//
// const someStopWordsSet = new Set([
//   'i',
//   'me',
//   'my',
//   'myself',
//   'we',
//   'our',
//   'ours',
//   'ourselves',
// ]);

// const arbChDigStr = fc.stringMatching(/^[a-zA-Z0-9]+$/);
// const arbExtraWhitespacesStr = fc.string({
//   unit: fc.constantFrom(' ', '\t', '\n'),
// });
// const arbPunctuationsStr = fc.string({
//   unit: fc.constantFrom(...somePunctuationsSet),
// });
// const arbStopWordsStr = fc.string({
//   unit: fc.constantFrom(...someStopWordsSet),
// });

// beforeEach(() => {
//   jest.useFakeTimers();
// });

test('stub test', () => {
  expect(true).toBe(true);
});

// describe('Normalize whitespace', () => {
//   const arbStr = fc
//     .array(fc.oneof(arbChDigStr, arbExtraWhitespacesStr))
//     .map((arr) => arr.join(''));
//
//   test('No leading or trailing whitespace', async () => {
//     await fc.assert(
//       fc.property(arbStr, (str) => {
//         const preprocessedStr = preprocessing.normalizeWhitespace(str);
//         let leadingTrailingWhitespace = false;
//         if (preprocessedStr.length > 0) {
//           if (preprocessedStr[0] === ' ') {
//             leadingTrailingWhitespace = true;
//           } else if (preprocessedStr[preprocessedStr.length - 1] === ' ') {
//             leadingTrailingWhitespace = true;
//           }
//         }
//         expect(leadingTrailingWhitespace).toBe(false);
//       })
//     );
//   });
//
//   test('No extra whitespace between words', async () => {
//     await fc.assert(
//       fc.property(arbStr, (str) => {
//         let whitespaceBetweenWords = false;
//         const preprocessedStr = preprocessing.normalizeWhitespace(str);
//         if (preprocessedStr.length > 0) {
//           for (let i = 1; i < preprocessedStr.length; i += 1) {
//             if (preprocessedStr[i] === ' ' && preprocessedStr[i - 1] === ' ') {
//               whitespaceBetweenWords = true;
//               break;
//             }
//           }
//         }
//         expect(whitespaceBetweenWords).toBe(false);
//       })
//     );
//   });
// });

// test('Replace punctuations with spaces', async () => {
//   const arbStr = fc
//     .array(fc.oneof(arbChDigStr, arbPunctuationsStr))
//     // Spaces between words
//     .map((arr) => arr.join(''));
//   await fc.assert(
//     fc.property(arbStr, (str) => {
//       let allPunctuationsReplaced = true;
//       const preprocessedStr = preprocessing.punctuationToSpace(str);
//       if (str.length > 0) {
//         for (let i = 0; i < str.length; i += 1) {
//           const oldCh = str[i];
//           const newCh = preprocessedStr[i];
//           if (somePunctuationsSet.has(oldCh)) {
//             if (newCh !== ' ') {
//               allPunctuationsReplaced = false;
//               break;
//             }
//           } else if (newCh !== oldCh) {
//             // Non-punctuations should be unreplaced
//             allPunctuationsReplaced = false;
//             break;
//           }
//         }
//       }
//       expect(allPunctuationsReplaced).toBe(true);
//     })
//   );
// });
//
// test('Remove stop words', async () => {
//   const arbStr = fc
//     .array(fc.oneof(arbChDigStr, arbStopWordsStr))
//     .map((arr) => arr.join(' '));
//   await fc.assert(
//     fc.property(arbStr, (str) => {
//       let allStopWordsRemoved = true;
//       const preprocessedStr = preprocessing.removeStopWords(str);
//       // Acc used to track individual words of preprocessed str in for loop
//       let word = '';
//       for (let i = 0; i < preprocessedStr.length; i += 1) {
//         const ch = preprocessedStr[i];
//         // Words delimited by space; reached end of word?
//         if (ch === ' ') {
//           if (someStopWordsSet.has(word)) {
//             allStopWordsRemoved = false;
//             break;
//           }
//           // Reset acc for next word
//           word = '';
//         } else {
//           word += ch;
//         }
//       }
//       expect(allStopWordsRemoved).toBe(true);
//     })
//   );
// });
//
// test('Combined normalizations', async () => {
//   const arbStr = fc
//     .array(
//       fc.oneof(
//         arbChDigStr,
//         arbExtraWhitespacesStr,
//         arbPunctuationsStr,
//         fc
//           .array(fc.oneof(arbChDigStr, arbStopWordsStr))
//           .map((arr) => arr.join(' '))
//       )
//     )
//     .map((arr) => arr.join(''));
//   await fc.assert(
//     fc.property(arbStr, (str) => {
//       let normalized = true;
//       const preprocessedStr = preprocessing.preprocessStr(str);
//       if (preprocessedStr.length > 0) {
//         if (preprocessedStr[0] === ' ') {
//           // Leading white space
//           normalized = false;
//         } else if (preprocessedStr[preprocessedStr.length - 1] === ' ') {
//           // Trailing white space
//           normalized = false;
//         } else {
//           let word = '';
//           for (let i = 0; i < preprocessedStr.length; i += 1) {
//             const ch = preprocessedStr[i];
//             if (i > 0) {
//               if (ch === ' ' && preprocessedStr[i - 1] === ' ') {
//                 // Whitespace b/w words
//                 normalized = false;
//                 break;
//               }
//             }
//             if (somePunctuationsSet.has(ch)) {
//               // Punctuation
//               normalized = false;
//               break;
//             }
//             if (ch === ' ') {
//               if (someStopWordsSet.has(word)) {
//                 // Stop word
//                 normalized = false;
//                 break;
//               }
//               word = '';
//             } else {
//               word += ch;
//             }
//           }
//         }
//       }
//       expect(normalized).toBe(true);
//     }),
//     { verbose: 1 }
//   );
// });
