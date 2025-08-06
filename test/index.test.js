import fc from 'fast-check';
import helloWorld from '../src/index';

test('helloWorld returns correct greeting', () => {
  expect(helloWorld()).toBe('Hello, World!');
  expect(helloWorld('Ivan')).toBe('Hello, Ivan!');
});

test('fast-check is working and integrated', () => {
  fc.assert(
    fc.property(fc.integer(), (x) => {
      expect(x + 0).toBe(x);
    })
  );
});

test('helloWorld output matches snapshot', () => {
  expect(helloWorld('Ivan')).toMatchSnapshot();
});
