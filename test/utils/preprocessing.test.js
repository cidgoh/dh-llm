import fc from 'fast-check';
import preprocessStr from '../../src/utils/preprocessing';

// TODO arbitrary fc vals for each condition, and also combined
const arbExtraWhitespaceStr = fc
  .array(
    fc.oneof(fc.string(), fc.string({ unit: fc.constantFrom(' ', '\t', '\n') }))
  )
  .map((arr) => arr.join(''));

test('Stub preprocessStr test', () => {
  fc.assert(
    fc.property(arbExtraWhitespaceStr, (str) => {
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
