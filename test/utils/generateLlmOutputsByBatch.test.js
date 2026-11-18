import { jest } from '@jest/globals';
import generateLlmOutputsByBatch from '../../src/utils/generateLlmOutputsByBatch.js';

describe('generateLlmOutputsByBatch', () => {
  const generatePrompt = jest.fn((batch) => JSON.stringify(batch));
  const generateOutput = jest.fn(async (prompt) => JSON.parse(prompt));

  afterEach(() => {
    jest.clearAllMocks();
  });

  test('generates repeated samples for each batch', async () => {
    const batches = [['apple', 'banana'], ['cherry']];
    const result = await generateLlmOutputsByBatch(
      batches,
      2,
      3,
      generatePrompt,
      generateOutput
    );
    expect(result).toStrictEqual([
      ['apple', 'banana'],
      ['apple', 'banana'],
      ['cherry'],
      ['cherry'],
    ]);
    expect(generatePrompt).toHaveBeenCalledTimes(2);
    expect(generatePrompt).toHaveBeenNthCalledWith(1, batches[0]);
    expect(generatePrompt).toHaveBeenNthCalledWith(2, batches[1]);
    expect(generateOutput).toHaveBeenCalledTimes(4);
    expect(generateOutput).toHaveBeenNthCalledWith(
      1,
      JSON.stringify(batches[0]),
      batches[0]
    );
    expect(generateOutput).toHaveBeenNthCalledWith(
      2,
      JSON.stringify(batches[0]),
      batches[0]
    );
    expect(generateOutput).toHaveBeenNthCalledWith(
      3,
      JSON.stringify(batches[1]),
      batches[1]
    );
    expect(generateOutput).toHaveBeenNthCalledWith(
      4,
      JSON.stringify(batches[1]),
      batches[1]
    );
  });

  test('returns an empty array when there are no batches', async () => {
    const result = await generateLlmOutputsByBatch(
      [],
      2,
      3,
      generatePrompt,
      generateOutput
    );
    expect(result).toStrictEqual([]);
    expect(generatePrompt).not.toHaveBeenCalled();
    expect(generateOutput).not.toHaveBeenCalled();
  });

  test('returns an empty array when samplesPerBatch is 0', async () => {
    const result = await generateLlmOutputsByBatch(
      [['apple'], ['banana']],
      0,
      3,
      generatePrompt,
      generateOutput
    );
    expect(result).toStrictEqual([]);
    expect(generateOutput).not.toHaveBeenCalled();
  });

  test('propagates errors from generatePrompt', async () => {
    generatePrompt.mockImplementationOnce(() => {
      throw new Error('Prompt generation failed');
    });
    await expect(
      generateLlmOutputsByBatch(
        [['apple']],
        1,
        3,
        generatePrompt,
        generateOutput
      )
    ).rejects.toThrow('Prompt generation failed');
    expect(generateOutput).not.toHaveBeenCalled();
  });

  test('propagates errors from generateOutput', async () => {
    generateOutput.mockRejectedValueOnce(new Error('LLM down'));
    await expect(
      generateLlmOutputsByBatch(
        [['apple']],
        1,
        3,
        generatePrompt,
        generateOutput
      )
    ).rejects.toThrow('LLM down');
    expect(generateOutput).toHaveBeenCalledTimes(1);
  });

  test('preserves result order regardless of completion order', async () => {
    const batches = [['a'], ['b'], ['c']];
    generateOutput.mockImplementation((prompt) => {
      const value = JSON.parse(prompt)[0];
      return new Promise((resolve) => {
        const delays = { a: 30, b: 20, c: 10 };
        setTimeout(() => resolve(value), delays[value]);
      });
    });
    const result = await generateLlmOutputsByBatch(
      batches,
      1,
      3,
      generatePrompt,
      generateOutput
    );
    expect(result).toStrictEqual(['a', 'b', 'c']);
  });

  test('does not exceed configured concurrency', async () => {
    let activeCalls = 0;
    let maxActiveCalls = 0;
    generateOutput.mockImplementation(async () => {
      activeCalls += 1;
      maxActiveCalls = Math.max(maxActiveCalls, activeCalls);
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
      activeCalls -= 1;
      return 'success';
    });
    const result = await generateLlmOutputsByBatch(
      [['a'], ['b'], ['c']],
      3,
      2,
      generatePrompt,
      generateOutput
    );
    expect(result).toHaveLength(9);
    expect(generateOutput).toHaveBeenCalledTimes(9);
    expect(maxActiveCalls).toBe(2);
  });
});
