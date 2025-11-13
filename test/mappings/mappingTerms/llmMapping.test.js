import llmMap, {
  zeroShotPrompt,
} from '../../../src/mappings/mappingTerms/llmMapping';

describe('zeroShotPrompt', () => {
  test('stub', () => {
    expect(zeroShotPrompt()).toEqual('');
  });
});

describe('llmMap', () => {
  test('stub', () => {
    expect(() => llmMap()).toThrow();
  });
});
