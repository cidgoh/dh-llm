import TermsFixtureSchema from '../../src/schemas/termsFixtureSchema.zod';

test('TermsFixture stub test', () => {
  expect(() => TermsFixtureSchema.parse({})).not.toThrow();
});
