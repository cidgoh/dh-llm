import { jest } from '@jest/globals';
import fc from 'fast-check';
import fs from 'fs';
import {
  arbDHSchemaSchemaFixture,
  actualMappingEvaluationFixture,
  arbMappingEvaluationFixture,
  simpleMappingEvaluation,
  arbString,
} from '../fixtures/sharedFixtures.js';
import MappingEvaluationSchema from '../../src/schemas/mappingEvaluationSchema.zod.js';
import parseDHSchemaYaml from '../../src/parsers/dhSchemaYamlParser.js';

jest.unstable_mockModule(
  '../../src/adapters/mappingEvaluationResultFromMappingResult.js',
  () => ({
    default: jest.fn(),
  })
);
jest.unstable_mockModule('../../src/mappings/normalizedExactMap.js', () => ({
  default: jest.fn(),
}));
jest.unstable_mockModule('../../src/mappings/fuzzyMap.js', () => ({
  default: jest.fn(),
}));
jest.unstable_mockModule('../../src/mappings/embedMap.js', () => ({
  default: jest.fn(),
}));
jest.unstable_mockModule('../../src/mappings/llmMap.js', () => ({
  default: jest.fn(),
}));
jest.unstable_mockModule('../../src/mappings/embedLlmMap.js', () => ({
  default: jest.fn(() => 'mockResult'),
}));

const { default: mappingEvaluationResultFromMappingResult } = await import(
  '../../src/adapters/mappingEvaluationResultFromMappingResult.js'
);
const { default: normalizedExactMapFn } = await import(
  '../../src/mappings/normalizedExactMap.js'
);
const { default: fuzzyMapFn } = await import('../../src/mappings/fuzzyMap.js');
const { default: embedMap } = await import('../../src/mappings/embedMap.js');
const { default: llmMap } = await import('../../src/mappings/llmMap.js');
const { default: embedLlmMap } = await import(
  '../../src/mappings/embedLlmMap.js'
);
const { default: MappingEvaluationResolver } = await import(
  '../../src/resolvers/mappingEvaluationResolver.js'
);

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

const actualDHSchemaFixture = parseDHSchemaYaml(
  fs.readFileSync('test/fixtures/dh-schemas/canada-covid19.yaml', 'utf8')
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

// We need to generate arbitrary slot-linked MappingEvaluation+DHSchema fixtures
const arbLinkedFixtures = arbString.chain((slotName) => {
  const dhSchemaWithSlot = arbDHSchemaSchemaFixture.map((dhSchema) => ({
    ...dhSchema,
    slots: {
      ...dhSchema.slots,
      [slotName]: {
        description: 'Ham spam eggs',
        any_of: [{ range: `${slotName}Enum` }],
      },
    },
    enums: {
      ...dhSchema.enums,
      [`${slotName}Enum`]: {
        permissible_values: { foo: {}, bar: {} },
      },
    },
  }));

  const mappingEvaluationWithSlot = arbMappingEvaluationFixture.map(
    (mappingEvaluation) => ({
      ...mappingEvaluation,
      slot: slotName,
    })
  );

  return fc.tuple(mappingEvaluationWithSlot, dhSchemaWithSlot);
});

describe('MappingEvaluationResolver constructor', () => {
  // Ensure shape has not distorted after processing in constructor
  test('Arbitrary fixture instance mappingEvaluation has valid shape', () => {
    fc.assert(
      fc.property(
        arbLinkedFixtures,
        ([mappingEvaluationFixture, dhSchemaFixture]) => {
          const instance = new MappingEvaluationResolver(
            mappingEvaluationFixture,
            dhSchemaFixture,
            mockClient,
            mockClientModels
          );
          expect(() => {
            MappingEvaluationSchema.parse(instance.mappingEvaluation);
          }).not.toThrow();
        }
      ),
      { verbose: 1 }
    );
  });

  // Ensure shape has not distorted after processing in constructor
  test('Actual fixture instance mappingEvaluation has valid shape', () => {
    const instance = new MappingEvaluationResolver(
      actualMappingEvaluationFixture,
      actualDHSchemaFixture,
      mockClient,
      mockClientModels
    );
    expect(() => {
      MappingEvaluationSchema.parse(instance.mappingEvaluation);
    }).not.toThrow();
  });

  test('Throws if mappingEvaluation is invalid', () => {
    expect(
      () =>
        new MappingEvaluationResolver(
          {},
          simpleDHSchema,
          mockClient,
          mockClientModels
        )
    ).toThrow();
  });

  test('Throws if dhSchema is invalid', () => {
    expect(
      () =>
        new MappingEvaluationResolver(
          simpleMappingEvaluation,
          {},
          mockClient,
          mockClientModels
        )
    ).toThrow();
  });

  test('Constructor sets mappingRequest values correctly', () => {
    const instance = new MappingEvaluationResolver(
      simpleMappingEvaluation,
      simpleDHSchema,
      mockClient,
      mockClientModels
    );
    expect(instance.mappingRequest).toEqual({
      fieldName: 'someSlot',
      fieldDescription: 'Some description',
      inputTerms: ['apple', 'banana', 'Apple', 'BANANA', 'appl', 'bnna'],
      targetTerms: ['foo', 'bar'],
    });
  });

  test('Throws if mappingEvaluation slot not in permissibleVals', () => {
    fc.assert(
      fc.property(
        arbLinkedFixtures,
        ([mappingEvaluationFixture, dhSchemaFixture]) => {
          const someMappingEvaluationFixture = {
            ...mappingEvaluationFixture,
            slot: `${mappingEvaluationFixture.slot}_missing`,
          };
          expect(
            () =>
              new MappingEvaluationResolver(
                someMappingEvaluationFixture,
                dhSchemaFixture,
                mockClient,
                mockClientModels
              )
          ).toThrow(
            `Slot "${someMappingEvaluationFixture.slot}" does not ` +
              'have an any_of pointing to enums in schema'
          );
        }
      ),
      { verbose: 1 }
    );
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
      const instance = new MappingEvaluationResolver(
        simpleMappingEvaluation,
        simpleDHSchema,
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
        new MappingEvaluationResolver(
          simpleMappingEvaluation,
          simpleDHSchema,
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
    const instance = new MappingEvaluationResolver(
      simpleMappingEvaluation,
      simpleDHSchema,
      client,
      mockClientModels
    );
    expect(instance.client).toBe(client);
    expect(instance.client.customProperty).toBe('preserved');
  });

  test('Constructor stores the supplied models', () => {
    const instance = new MappingEvaluationResolver(
      simpleMappingEvaluation,
      simpleDHSchema,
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
        new MappingEvaluationResolver(
          simpleMappingEvaluation,
          simpleDHSchema,
          mockClient,
          clientModels
        )
    ).toThrow();
  });
});

describe('MappingEvaluationResolver mapping capabilities', () => {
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
    new MappingEvaluationResolver(
      simpleMappingEvaluation,
      simpleDHSchema,
      client,
      clientModels
    );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('embedMap works with embeddings-only configuration', async () => {
    const instance = createResolver(embeddingsClient, embeddingModels);
    embedMap.mockResolvedValue('mockMappingResult');
    mappingEvaluationResultFromMappingResult.mockReturnValue(
      'mockMappingEvaluationResult'
    );
    await expect(instance.embedMap()).resolves.toBe(
      'mockMappingEvaluationResult'
    );
    expect(embedMap).toHaveBeenCalledWith(
      instance.mappingRequest,
      embeddingsClient,
      embeddingModels.embedding,
      expect.any(Object)
    );
  });

  test('embedMap rejects chat-only client', async () => {
    const instance = createResolver(chatClient, mockClientModels);
    await expect(instance.embedMap()).rejects.toThrow(
      new TypeError('Client does not support embeddings.')
    );
    expect(embedMap).not.toHaveBeenCalled();
  });

  test('embedMap rejects missing embedding model', async () => {
    const instance = createResolver(mockClient, chatModels);
    await expect(instance.embedMap()).rejects.toThrow(
      new TypeError('No embedding model configured.')
    );
    expect(embedMap).not.toHaveBeenCalled();
  });

  test('llmMap works with chat-only configuration', async () => {
    const instance = createResolver(chatClient, chatModels);
    llmMap.mockResolvedValue('mockMappingResult');
    mappingEvaluationResultFromMappingResult.mockReturnValue(
      'mockMappingEvaluationResult'
    );
    await expect(instance.llmMap()).resolves.toBe(
      'mockMappingEvaluationResult'
    );
    expect(llmMap).toHaveBeenCalledWith(
      instance.mappingRequest,
      chatClient,
      chatModels.chat,
      expect.any(Object)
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

describe('MappingEvaluationResolver wrappers called correctly', () => {
  let instance;

  beforeEach(() => {
    jest.clearAllMocks();
    instance = new MappingEvaluationResolver(
      simpleMappingEvaluation,
      simpleDHSchema,
      mockClient,
      mockClientModels
    );
  });

  test('normalizedExactMap', () => {
    normalizedExactMapFn.mockReturnValue('mockMappingResult');
    mappingEvaluationResultFromMappingResult.mockReturnValue(
      'mockMappingEvaluationResult'
    );
    const result = instance.normalizedExactMap();
    expect(normalizedExactMapFn).toHaveBeenCalledWith(instance.mappingRequest);
    expect(mappingEvaluationResultFromMappingResult).toHaveBeenCalledWith(
      instance.mappingEvaluation,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingEvaluationResult');
  });

  test('fuzzyMap', () => {
    fuzzyMapFn.mockReturnValue('mockMappingResult');
    mappingEvaluationResultFromMappingResult.mockReturnValue(
      'mockMappingEvaluationResult'
    );
    const result = instance.fuzzyMap();
    expect(fuzzyMapFn).toHaveBeenCalledWith(instance.mappingRequest, 5);
    expect(mappingEvaluationResultFromMappingResult).toHaveBeenCalledWith(
      instance.mappingEvaluation,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingEvaluationResult');
  });

  test('fuzzyMap - user specified variables', () => {
    fuzzyMapFn.mockReturnValue('mockMappingResult');
    mappingEvaluationResultFromMappingResult.mockReturnValue(
      'mockMappingEvaluationResult'
    );
    const result = instance.fuzzyMap(3);
    expect(fuzzyMapFn).toHaveBeenCalledWith(instance.mappingRequest, 3);
    expect(mappingEvaluationResultFromMappingResult).toHaveBeenCalledWith(
      instance.mappingEvaluation,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingEvaluationResult');
  });

  test('embedMap', async () => {
    embedMap.mockReturnValue('mockMappingResult');
    mappingEvaluationResultFromMappingResult.mockReturnValue(
      'mockMappingEvaluationResult'
    );
    const result = await instance.embedMap();
    expect(embedMap).toHaveBeenCalledWith(
      instance.mappingRequest,
      mockClient,
      'embedding-model',
      {
        topN: 5,
        groupMargin: 0.1,
        minSimilarity: 0.5,
        contextWeight: 0.2,
      }
    );
    expect(mappingEvaluationResultFromMappingResult).toHaveBeenCalledWith(
      instance.mappingEvaluation,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingEvaluationResult');
  });

  test('embedMap - user specified variables', async () => {
    embedMap.mockReturnValue('mockMappingResult');
    mappingEvaluationResultFromMappingResult.mockReturnValue(
      'mockMappingEvaluationResult'
    );
    const result = await instance.embedMap({
      topN: 10,
      groupMargin: 0.2,
      minSimilarity: 1,
      contextWeight: 0.4,
    });
    expect(embedMap).toHaveBeenCalledWith(
      instance.mappingRequest,
      mockClient,
      'embedding-model',
      {
        topN: 10,
        groupMargin: 0.2,
        minSimilarity: 1,
        contextWeight: 0.4,
      }
    );
    expect(mappingEvaluationResultFromMappingResult).toHaveBeenCalledWith(
      instance.mappingEvaluation,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingEvaluationResult');
  });

  test('llmMap', async () => {
    llmMap.mockReturnValue('mockMappingResult');
    mappingEvaluationResultFromMappingResult.mockReturnValue(
      'mockMappingEvaluationResult'
    );
    const result = await instance.llmMap();
    expect(llmMap).toHaveBeenCalledWith(
      instance.mappingRequest,
      mockClient,
      'chat-model',
      {
        topN: 5,
        batchSize: 50,
        samplesPerBatch: 3,
        concurrency: 15,
      }
    );
    expect(mappingEvaluationResultFromMappingResult).toHaveBeenCalledWith(
      instance.mappingEvaluation,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingEvaluationResult');
  });

  test('llmMap - user specified variables', async () => {
    llmMap.mockReturnValue('mockMappingResult');
    mappingEvaluationResultFromMappingResult.mockReturnValue(
      'mockMappingEvaluationResult'
    );
    const result = await instance.llmMap({
      topN: 10,
      batchSize: 25,
      samplesPerBatch: 6,
      concurrency: 3,
    });
    expect(llmMap).toHaveBeenCalledWith(
      instance.mappingRequest,
      mockClient,
      'chat-model',
      {
        topN: 10,
        batchSize: 25,
        samplesPerBatch: 6,
        concurrency: 3,
      }
    );
    expect(mappingEvaluationResultFromMappingResult).toHaveBeenCalledWith(
      instance.mappingEvaluation,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingEvaluationResult');
  });

  test('embedLlmMap', async () => {
    embedLlmMap.mockReturnValue('mockMappingResult');
    mappingEvaluationResultFromMappingResult.mockReturnValue(
      'mockMappingEvaluationResult'
    );
    const result = await instance.embedLlmMap();
    expect(embedLlmMap).toHaveBeenCalledWith(
      instance.mappingRequest,
      mockClient,
      'embedding-model',
      'chat-model',
      {
        topN: 10,
        topK: 10,
        minSimilarity: 0.5,
        contextWeight: 0.2,
        confidenceGroupMargin: 0.1,
        batchSize: 50,
        samplesPerBatch: 3,
        concurrency: 15,
      }
    );
    expect(mappingEvaluationResultFromMappingResult).toHaveBeenCalledWith(
      instance.mappingEvaluation,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingEvaluationResult');
  });

  test('embedLlmMap - user specified variables', async () => {
    embedLlmMap.mockReturnValue('mockMappingResult');
    mappingEvaluationResultFromMappingResult.mockReturnValue(
      'mockMappingEvaluationResult'
    );
    const result = await instance.embedLlmMap({
      topN: 10,
      topK: 20,
      minSimilarity: 0.1,
      contextWeight: 0.1,
      confidenceGroupMargin: 0.5,
      batchSize: 25,
      samplesPerBatch: 2,
      concurrency: 20,
    });
    expect(embedLlmMap).toHaveBeenCalledWith(
      instance.mappingRequest,
      mockClient,
      'embedding-model',
      'chat-model',
      {
        topN: 10,
        topK: 20,
        minSimilarity: 0.1,
        contextWeight: 0.1,
        confidenceGroupMargin: 0.5,
        batchSize: 25,
        samplesPerBatch: 2,
        concurrency: 20,
      }
    );
    expect(mappingEvaluationResultFromMappingResult).toHaveBeenCalledWith(
      instance.mappingEvaluation,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingEvaluationResult');
  });
});
