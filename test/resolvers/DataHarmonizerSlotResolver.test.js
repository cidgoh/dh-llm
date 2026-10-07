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
  responses: {
    create: jest.fn(),
  },
  embeddings: {
    create: jest.fn(),
  },
};

describe('DataHarmonizerSlotResolver constructor', () => {
  test('Constructor sets mappingRequest values correctly', () => {
    const instance = new DataHarmonizerSlotResolver(
      simpleDHSchema,
      'someSlot',
      ['apple', 'banana', 'apple'],
      mockClient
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
      mockClient
    );
    expect(instance.mappingRequest.inputTerms).toStrictEqual([
      'apple',
      'banana',
    ]);
  });

  test('Constructor excludes empty strings', () => {
    const instance = new DataHarmonizerSlotResolver(
      simpleDHSchema,
      'someSlot',
      ['apple', '', 'banana', ''],
      mockClient
    );
    expect(instance.mappingRequest.inputTerms).toStrictEqual([
      'apple',
      'banana',
    ]);
  });

  test('Constructor excludes input values already in target terms', () => {
    const instance = new DataHarmonizerSlotResolver(
      simpleDHSchema,
      'someSlot',
      ['apple', 'foo', 'banana', 'bar', 'FOO'],
      mockClient
    );
    expect(instance.mappingRequest.inputTerms).toStrictEqual([
      'apple',
      'banana',
      'FOO',
    ]);
  });

  test('Throws if slotName not in permissible values', () => {
    expect(
      () =>
        new DataHarmonizerSlotResolver(
          simpleDHSchema,
          'missingSlot',
          simpleInputVals,
          mockClient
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
          mockClient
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
          mockClient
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
          mockClient
        )
    ).toThrow();
  });

  test('Throws if client is invalid', () => {
    expect(
      () =>
        new DataHarmonizerSlotResolver(
          simpleDHSchema,
          'someSlot',
          simpleInputVals,
          {}
        )
    ).toThrow();
  });
});

describe('DataHarmonizerSlotResolver wrappers called correctly', () => {
  let instance;
  let client;

  beforeEach(() => {
    jest.clearAllMocks();
    instance = new DataHarmonizerSlotResolver(
      simpleDHSchema,
      'someSlot',
      simpleInputVals,
      mockClient
    );
    client = instance.client;
  });

  test('llmMap', async () => {
    llmMap.mockReturnValue(mockMappingResult);
    const result = await instance.llmMap();
    expect(llmMap).toHaveBeenCalledWith(instance.mappingRequest, client, {});
    expect(result).toStrictEqual(mockMappingResult);
  });

  test('llmMap - user specified variables', async () => {
    llmMap.mockReturnValue(mockMappingResult);
    const result = await instance.llmMap({
      topN: 10,
      batchSize: 25,
      samplesPerBatch: 6,
      concurrency: 3,
    });
    expect(llmMap).toHaveBeenCalledWith(instance.mappingRequest, client, {
      topN: 10,
      batchSize: 25,
      samplesPerBatch: 6,
      concurrency: 3,
    });
    expect(result).toStrictEqual(mockMappingResult);
  });

  test('embedLlmMap', async () => {
    embedLlmMap.mockReturnValue(mockMappingResult);
    const result = await instance.embedLlmMap();
    expect(embedLlmMap).toHaveBeenCalledWith(
      instance.mappingRequest,
      client,
      {}
    );
    expect(result).toStrictEqual(mockMappingResult);
  });

  test('embedLlmMap - user specified variables', async () => {
    embedLlmMap.mockReturnValue(mockMappingResult);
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
    expect(embedLlmMap).toHaveBeenCalledWith(instance.mappingRequest, client, {
      topN: 10,
      topK: 20,
      minSimilarity: 0.1,
      contextWeight: 0.1,
      confidenceGroupMargin: 0.5,
      batchSize: 25,
      samplesPerBatch: 2,
      concurrency: 20,
    });
    expect(result).toStrictEqual(mockMappingResult);
  });
});
