import helloWorld from '../src/index';

test('helloWorld returns correct greeting', () => {
  expect(helloWorld()).toBe('Hello, World!');
  expect(helloWorld('Ivan')).toBe('Hello, Ivan!');
});
