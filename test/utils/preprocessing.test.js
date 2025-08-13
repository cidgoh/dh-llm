import fc from 'fast-check';
import preprocessStr from '../../src/utils/preprocessing';

// TODO arbitrary fc vals for each condition, and also combined

test('Stub preprocessStr test', () => {
  fc.assert(
    fc.property(fc.string(), (str) => {
      const preprocessedStr = str.toLowerCase();
      // TODO other preprocessing
      expect(preprocessStr(str)).toBe(preprocessedStr);
    }),
    { verbose: 1 }
  );
});
