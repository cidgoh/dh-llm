import { jest } from '@jest/globals';
import OpenAI from 'openai';
import createOpenAIClient from '../../src/lib/openaiClient';

describe('createOpenAIClient', () => {
  const OLD_ENV = process.env;
  let spy;

  beforeEach(() => {
    process.env = { ...OLD_ENV };
    delete process.env.OPENAI_API_KEY;
    // OpenAI is a class
    spy = jest.spyOn(OpenAI.prototype, 'constructor');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.env = OLD_ENV;
  });

  test('throws when no key provided', () => {
    expect(() => createOpenAIClient()).toThrow(
      'OpenAI API key is missing. Set process.env.OPENAI_API_KEY or pass ' +
        'apiKey explicitly.'
    );
    expect(spy).not.toHaveBeenCalled();
  });

  test('uses explicit key', () => {
    const key = 'sk-explicit';
    const client = createOpenAIClient(key);
    expect(client).toBeInstanceOf(OpenAI);
    expect(client.apiKey).toBe(key);
  });

  test('uses env key', () => {
    process.env.OPENAI_API_KEY = 'sk-env';
    const client = createOpenAIClient();
    expect(client).toBeInstanceOf(OpenAI);
    expect(client.apiKey).toBe('sk-env');
  });
});
