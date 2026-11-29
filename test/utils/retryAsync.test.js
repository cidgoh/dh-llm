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

  test('logs each failed attempt', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const firstError = new Error('First failure');
    const secondError = new Error('Second failure');
    const operation = jest
      .fn()
      .mockRejectedValueOnce(firstError)
      .mockRejectedValueOnce(secondError)
      .mockResolvedValueOnce('success');
    try {
      await retryAsync(operation, 3);
      expect(warnSpy).toHaveBeenCalledTimes(2);
      expect(warnSpy).toHaveBeenNthCalledWith(
        1,
        'Attempt 1/3 failed:',
        firstError
      );
      expect(warnSpy).toHaveBeenNthCalledWith(
        2,
        'Attempt 2/3 failed:',
        secondError
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  test('logs the final failed attempt', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const error = new Error('Failure');
    const operation = jest.fn().mockRejectedValue(error);
    try {
      await expect(retryAsync(operation, 2)).rejects.toBe(error);
      expect(warnSpy).toHaveBeenCalledTimes(2);
      expect(warnSpy).toHaveBeenLastCalledWith('Attempt 2/2 failed:', error);
    } finally {
      warnSpy.mockRestore();
    }
  });

  test('throws when maxAttempts is zero', async () => {
    const operation = jest.fn();
    await expect(retryAsync(operation, 0)).rejects.toThrow(
      'Unexpected retry loop termination'
    );
    expect(operation).not.toHaveBeenCalled();
  });
});
