import { jest } from '@jest/globals';

jest.unstable_mockModule('../../src/mappings/llmMap.js', () => ({
  default: jest.fn(),
}));
jest.unstable_mockModule('../../src/mappings/embedLlmMap.js', () => ({
  default: jest.fn(() => 'mockResult'),
}));

const { default: llmMap } = await import('../../src/mappings/llmMap.js');
const { default: embedLlmMap } = await import(
  '../../src/mappings/embedLlmMap.js'
);
const { default: DataHarmonizerSlotResolver } = await import(
  '../../src/resolvers/DataHarmonizerSlotResolver.js'
);

const simpleDHSchema = {
  classes: {},
  slots: {
    someSlot: {
      description: 'Some description',
      any_of: [{ range: 'someEnum' }],
    },
  },
  enums: {
    someEnum: { permissible_values: { foo: {}, bar: {} } },
  },
};

const simpleInputVals = ['apple', 'banana'];

const mockMappingResult = {
  apple: ['foo'],
  banana: ['bar'],
};

const mockClient = {
  chat: {
    completions: {
      create: jest.fn(),
    },
  },
  embeddings: {
    create: jest.fn(),
  },
};

const mockClientModels = {
  chat: 'chat-model',
  embedding: 'embedding-model',
};
const chatModels = {
  chat: 'chat-model',
};
const embeddingModels = {
  embedding: 'embedding-model',
};

describe('DataHarmonizerSlotResolver constructor', () => {
  test('Constructor sets mappingRequest values correctly', () => {
    const instance = new DataHarmonizerSlotResolver(
      simpleDHSchema,
      'someSlot',
      ['apple', 'banana', 'apple'],
      mockClient,
      mockClientModels
    );
    expect(instance.mappingRequest).toStrictEqual({
      fieldName: 'someSlot',
      fieldDescription: 'Some description',
      inputTerms: ['apple', 'banana'],
      targetTerms: ['foo', 'bar'],
    });
  });

  test('Constructor excludes non-string input values', () => {
    const instance = new DataHarmonizerSlotResolver(
      simpleDHSchema,
      'someSlot',
      ['apple', null, 123, 'banana'],
      mockClient,
      mockClientModels
    );
    expect(instance.mappingRequest.inputTerms).toStrictEqual([
      'apple',
      'banana',
    ]);
  });

  test('Constructor accepts clients with different capabilities', () => {
    const chatClient = {
      chat: {
        completions: {
          create: jest.fn(),
        },
      },
    };
    const embeddingsClient = {
      embeddings: {
        create: jest.fn(),
      },
    };
    [chatClient, embeddingsClient, mockClient].forEach((client) => {
      const instance = new DataHarmonizerSlotResolver(
        simpleDHSchema,
        'someSlot',
        simpleInputVals,
        client,
        mockClientModels
      );
      expect(instance.client).toBe(client);
    });
  });

  test.each([
    undefined,
    null,
    {},
    { chat: {} },
    { chat: { completions: {} } },
    { chat: { completions: { create: 'not a function' } } },
    { embeddings: {} },
    { embeddings: { create: 'not a function' } },
  ])('Constructor rejects invalid client: %p', (client) => {
    expect(
      () =>
        new DataHarmonizerSlotResolver(
          simpleDHSchema,
          'someSlot',
          simpleInputVals,
          client,
          mockClientModels
        )
    ).toThrow();
  });

  test('Constructor preserves additional client properties', () => {
    const client = {
      chat: {
        completions: {
          create: jest.fn(),
        },
      },
      embeddings: {
        create: jest.fn(),
      },
      baseURL: 'http://localhost:8000/v1',
      customProperty: 'preserved',
    };
    const instance = new DataHarmonizerSlotResolver(
      simpleDHSchema,
      'someSlot',
      simpleInputVals,
      client,
      mockClientModels
    );
    expect(instance.client).toBe(client);
    expect(instance.client.customProperty).toBe('preserved');
  });

  test('Constructor stores the supplied models', () => {
    const instance = new DataHarmonizerSlotResolver(
      simpleDHSchema,
      'someSlot',
      simpleInputVals,
      mockClient,
      mockClientModels
    );
    expect(instance.clientModels).toStrictEqual(mockClientModels);
  });

  test.each([
    undefined,
    null,
    {},
    { chat: '' },
    { embedding: '' },
    { chat: 123 },
    { embedding: 123 },
  ])('Constructor rejects invalid models: %p', (clientModels) => {
    expect(
      () =>
        new DataHarmonizerSlotResolver(
          simpleDHSchema,
          'someSlot',
          simpleInputVals,
          mockClient,
          clientModels
        )
    ).toThrow();
  });

  test('Throws if slotName not in permissible values', () => {
    expect(
      () =>
        new DataHarmonizerSlotResolver(
          simpleDHSchema,
          'missingSlot',
          simpleInputVals,
          mockClient,
          mockClientModels
        )
    ).toThrow(
      'Slot "missingSlot" does not have an any_of pointing to enums in schema'
    );
  });

  test('Throws if dhSchema is invalid', () => {
    expect(
      () =>
        new DataHarmonizerSlotResolver(
          {},
          'someSlot',
          simpleInputVals,
          mockClient,
          mockClientModels
        )
    ).toThrow();
  });

  test('Throws if slotName is not a string', () => {
    expect(
      () =>
        new DataHarmonizerSlotResolver(
          simpleDHSchema,
          123,
          simpleInputVals,
          mockClient,
          mockClientModels
        )
    ).toThrow();
  });

  test('Throws if inputVals is invalid', () => {
    expect(
      () =>
        new DataHarmonizerSlotResolver(
          simpleDHSchema,
          'someSlot',
          123,
          mockClient,
          mockClientModels
        )
    ).toThrow();
  });
});

describe('DataHarmonizerSlotResolver mapping capabilities', () => {
  const chatClient = {
    chat: {
      completions: {
        create: jest.fn(),
      },
    },
  };
  const embeddingsClient = {
    embeddings: {
      create: jest.fn(),
    },
  };

  // eslint-disable-next-line jsdoc/require-jsdoc
  const createResolver = (client, clientModels) =>
    new DataHarmonizerSlotResolver(
      simpleDHSchema,
      'someSlot',
      simpleInputVals,
      client,
      clientModels
    );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('llmMap works with chat-only configuration', async () => {
    const instance = createResolver(chatClient, chatModels);
    llmMap.mockResolvedValue(mockMappingResult);
    await expect(instance.llmMap()).resolves.toStrictEqual(mockMappingResult);
    expect(llmMap).toHaveBeenCalledWith(
      instance.mappingRequest,
      chatClient,
      chatModels.chat,
      {}
    );
  });

  test('llmMap rejects embeddings-only client', async () => {
    const instance = createResolver(embeddingsClient, mockClientModels);
    await expect(instance.llmMap()).rejects.toThrow(
      new TypeError('Client does not support chat.')
    );
    expect(llmMap).not.toHaveBeenCalled();
  });

  test('llmMap rejects missing chat model', async () => {
    const instance = createResolver(mockClient, embeddingModels);
    await expect(instance.llmMap()).rejects.toThrow(
      new TypeError('No chat model configured.')
    );
    expect(llmMap).not.toHaveBeenCalled();
  });

  test('embedLlmMap rejects chat-only client', async () => {
    const instance = createResolver(chatClient, mockClientModels);
    await expect(instance.embedLlmMap()).rejects.toThrow(
      new TypeError('Client does not support embeddings.')
    );
    expect(embedLlmMap).not.toHaveBeenCalled();
  });

  test('embedLlmMap rejects embeddings-only client', async () => {
    const instance = createResolver(embeddingsClient, mockClientModels);
    await expect(instance.embedLlmMap()).rejects.toThrow(
      new TypeError('Client does not support chat.')
    );
    expect(embedLlmMap).not.toHaveBeenCalled();
  });

  test('embedLlmMap rejects missing chat model', async () => {
    const instance = createResolver(mockClient, embeddingModels);
    await expect(instance.embedLlmMap()).rejects.toThrow(
      new TypeError('No chat model configured.')
    );
    expect(embedLlmMap).not.toHaveBeenCalled();
  });

  test('embedLlmMap rejects missing embedding model', async () => {
    const instance = createResolver(mockClient, chatModels);
    await expect(instance.embedLlmMap()).rejects.toThrow(
      new TypeError('No embedding model configured.')
    );
    expect(embedLlmMap).not.toHaveBeenCalled();
  });
});

describe('DataHarmonizerSlotResolver wrappers called correctly', () => {
  let instance;

  beforeEach(() => {
    jest.clearAllMocks();
    instance = new DataHarmonizerSlotResolver(
      simpleDHSchema,
      'someSlot',
      simpleInputVals,
      mockClient,
      mockClientModels
    );
  });

  test('llmMap', async () => {
    llmMap.mockResolvedValue(mockMappingResult);
    const result = await instance.llmMap();
    expect(llmMap).toHaveBeenCalledWith(
      instance.mappingRequest,
      mockClient,
      'chat-model',
      {}
    );
    expect(result).toStrictEqual(mockMappingResult);
  });

  test('llmMap - user specified variables', async () => {
    llmMap.mockResolvedValue(mockMappingResult);
    const options = {
      topN: 10,
      batchSize: 25,
      samplesPerBatch: 6,
      concurrency: 3,
    };
    const result = await instance.llmMap(options);
    expect(llmMap).toHaveBeenCalledWith(
      instance.mappingRequest,
      mockClient,
      'chat-model',
      options
    );
    expect(result).toStrictEqual(mockMappingResult);
  });

  test('embedLlmMap', async () => {
    embedLlmMap.mockResolvedValue(mockMappingResult);
    const result = await instance.embedLlmMap();
    expect(embedLlmMap).toHaveBeenCalledWith(
      instance.mappingRequest,
      mockClient,
      'embedding-model',
      'chat-model',
      {}
    );
    expect(result).toStrictEqual(mockMappingResult);
  });

  test('embedLlmMap - user specified variables', async () => {
    embedLlmMap.mockResolvedValue(mockMappingResult);
    const options = {
      topN: 10,
      topK: 20,
      minSimilarity: 0.1,
      contextWeight: 0.1,
      confidenceGroupMargin: 0.5,
      batchSize: 25,
      samplesPerBatch: 2,
      concurrency: 20,
    };
    const result = await instance.embedLlmMap(options);
    expect(embedLlmMap).toHaveBeenCalledWith(
      instance.mappingRequest,
      mockClient,
      'embedding-model',
      'chat-model',
      options
    );
    expect(result).toStrictEqual(mockMappingResult);
  });
});
