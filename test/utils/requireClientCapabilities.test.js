import { jest } from '@jest/globals';
import requireClientCapabilities from '../../src/utils/requireClientCapabilities.js';

describe('requireClientCapabilities', () => {
  const chatClient = {
    chat: { completions: { create: jest.fn() } },
  };
  const embeddingsClient = {
    embeddings: { create: jest.fn() },
  };

  const fullClient = {
    ...chatClient,
    ...embeddingsClient,
  };

  test('Does not throw when all required capabilities are supported', () => {
    expect(() =>
      requireClientCapabilities(fullClient, ['chat', 'embeddings'])
    ).not.toThrow();
    expect(() => requireClientCapabilities(chatClient, ['chat'])).not.toThrow();
    expect(() =>
      requireClientCapabilities(embeddingsClient, ['embeddings'])
    ).not.toThrow();
  });

  test('Does not throw when no capabilities are required', () => {
    expect(() => requireClientCapabilities(chatClient, [])).not.toThrow();
  });

  test('Throws when a required capability is missing', () => {
    expect(() => requireClientCapabilities(chatClient, ['embeddings'])).toThrow(
      new TypeError('Client does not support embeddings.')
    );
    expect(() => requireClientCapabilities(embeddingsClient, ['chat'])).toThrow(
      new TypeError('Client does not support chat.')
    );
  });

  test('Throws when one of multiple required capabilities is missing', () => {
    expect(() =>
      requireClientCapabilities(chatClient, ['chat', 'embeddings'])
    ).toThrow(new TypeError('Client does not support embeddings.'));
  });
});
