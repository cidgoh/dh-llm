import { actualMappingTermsResultsFixture } from '../fixtures/sharedFixtures';
import toMatchRBOSnapshot from './rboSnapshot';

test('Stub rbo snapshot fn', () => {
  const result = toMatchRBOSnapshot(
    actualMappingTermsResultsFixture,
    actualMappingTermsResultsFixture
  );
  expect(result.pass).toBe(false);
  expect(result.message).toEqual(expect.any(Function));
  expect(result.message()).toBe('');
});
