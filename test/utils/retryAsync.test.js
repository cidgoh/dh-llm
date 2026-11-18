import { jest } from '@jest/globals';
import retryAsync from '../../src/utils/retryAsync.js';

describe('retryAsync', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  test('returns the result when the first attempt succeeds', async () => {
    const operation = jest.fn().mockResolvedValue('success');
    const result = await retryAsync(operation, 3);
    expect(result).toBe('success');
    expect(operation).toHaveBeenCalledTimes(1);
  });

  test('retries after failures until an attempt succeeds', async () => {
    const operation = jest
      .fn()
      .mockRejectedValueOnce(new Error('First failure'))
      .mockRejectedValueOnce(new Error('Second failure'))
      .mockResolvedValueOnce('success');
    const result = await retryAsync(operation, 3);
    expect(result).toBe('success');
    expect(operation).toHaveBeenCalledTimes(3);
  });

  test('throws the final error after exhausting all attempts', async () => {
    const operation = jest
      .fn()
      .mockRejectedValueOnce(new Error('First failure'))
      .mockRejectedValueOnce(new Error('Second failure'))
      .mockRejectedValueOnce(new Error('Final failure'));
    await expect(retryAsync(operation, 3)).rejects.toThrow('Final failure');
    expect(operation).toHaveBeenCalledTimes(3);
  });

  test('respects maxAttempts', async () => {
    const operation = jest.fn().mockRejectedValue(new Error('Failure'));
    await expect(retryAsync(operation, 5)).rejects.toThrow('Failure');
    expect(operation).toHaveBeenCalledTimes(5);
  });

  test('does not retry when maxAttempts is 1', async () => {
    const operation = jest.fn().mockRejectedValue(new Error('Failure'));
    await expect(retryAsync(operation, 1)).rejects.toThrow('Failure');
    expect(operation).toHaveBeenCalledTimes(1);
  });

  test('returns the result of a synchronous operation', async () => {
    const operation = jest.fn(() => 42);
    const result = await retryAsync(operation, 3);
    expect(result).toBe(42);
    expect(operation).toHaveBeenCalledTimes(1);
  });
});
