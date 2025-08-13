import fc from 'fast-check';
import preprocessStr from '../../src/utils/preprocessing';

// TODO arbitrary fc vals for each condition, and also combined
const somePunctuations = [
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

const arbExtraWhiteSpacesStr = fc.string({
  unit: fc.constantFrom(' ', '\t', '\n'),
});
const arbPunctuationsStr = fc.string({
  unit: fc.constantFrom(...somePunctuations),
});

test('Stub preprocessStr test', () => {
  const arbStr = fc
    .array(fc.oneof(fc.string(), arbExtraWhiteSpacesStr, arbPunctuationsStr))
    .map((arr) => arr.join(''));
  fc.assert(
    fc.property(arbStr, (str) => {
      const preprocessedStr = str
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .replace(/\p{P}/gu, '');
      // TODO other preprocessing
      expect(preprocessStr(str)).toBe(preprocessedStr);
    }),
    { verbose: 1 }
  );
});
