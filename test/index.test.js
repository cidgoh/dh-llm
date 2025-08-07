import fc from 'fast-check';
import { fuzzyMatch, helloWorld } from '../src/index';

// TODO I'm guessing this will have to be snapshot
test('fuzzyMatch stub test', () => {
  expect(fuzzyMatch([])).toEqual([]);
});

// TODO remove
test('helloWorld returns correct greeting', () => {
  expect(helloWorld()).toBe('Hello, World!');
  expect(helloWorld('Ivan')).toBe('Hello, Ivan!');
});

// TODO remove
test('fast-check is working and integrated', () => {
  fc.assert(
    fc.property(fc.integer(), (x) => {
      expect(x + 0).toBe(x);
    })
  );
});

// TODO remove
test('helloWorld output matches snapshot', () => {
  expect(helloWorld('Ivan')).toMatchSnapshot();
});
