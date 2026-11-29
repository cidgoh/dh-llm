import { jest } from '@jest/globals';
import requireMappingCapabilities from '../../src/utils/requireMappingCapabilities.js';

describe('requireMappingCapabilities', () => {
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

  const chatModels = { chat: 'chat-model' };
  const embeddingModels = { embedding: 'embedding-model' };
  const fullModels = {
    ...chatModels,
    ...embeddingModels,
  };

  test('Does not throw when all capabilities+models are available', () => {
    expect(() =>
      requireMappingCapabilities(fullClient, fullModels, ['chat', 'embeddings'])
    ).not.toThrow();
    expect(() =>
      requireMappingCapabilities(chatClient, chatModels, ['chat'])
    ).not.toThrow();
    expect(() =>
      requireMappingCapabilities(embeddingsClient, embeddingModels, [
        'embeddings',
      ])
    ).not.toThrow();
  });

  test('Does not throw when no capabilities are required', () => {
    expect(() =>
      requireMappingCapabilities(chatClient, chatModels, [])
    ).not.toThrow();
  });

  test('Throws when a required client capability is missing', () => {
    expect(() =>
      requireMappingCapabilities(chatClient, fullModels, ['embeddings'])
    ).toThrow(new TypeError('Client does not support embeddings.'));
    expect(() =>
      requireMappingCapabilities(embeddingsClient, fullModels, ['chat'])
    ).toThrow(new TypeError('Client does not support chat.'));
  });

  test('Throws when a required model is missing', () => {
    expect(() =>
      requireMappingCapabilities(fullClient, embeddingModels, ['chat'])
    ).toThrow(new TypeError('No chat model configured.'));
    expect(() =>
      requireMappingCapabilities(fullClient, chatModels, ['embeddings'])
    ).toThrow(new TypeError('No embedding model configured.'));
  });

  test('Throws when one of multiple client capabilities is missing', () => {
    expect(() =>
      requireMappingCapabilities(chatClient, fullModels, ['chat', 'embeddings'])
    ).toThrow(new TypeError('Client does not support embeddings.'));
  });

  test('Throws when one of multiple models is missing', () => {
    expect(() =>
      requireMappingCapabilities(fullClient, chatModels, ['chat', 'embeddings'])
    ).toThrow(new TypeError('No embedding model configured.'));
  });

  test('Checks client capabilities before models', () => {
    expect(() =>
      requireMappingCapabilities(embeddingsClient, embeddingModels, ['chat'])
    ).toThrow(new TypeError('Client does not support chat.'));
  });
});
