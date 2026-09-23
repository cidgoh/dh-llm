import { jest } from '@jest/globals';
import fc from 'fast-check';
import { OpenAI } from 'openai';
import {
  arbDHSchemaSchemaFixture,
  actualMappingTermsFixture,
  arbMappingTermsFixture,
  simpleMappingTerms,
} from '../fixtures/sharedFixtures.js';
import MappingTermsSchema from '../../src/schemas/mappingTermsSchema.zod.js';
import parseDHSchemaYaml from '../../src/parsers/dhSchemaYamlParser.js';

jest.unstable_mockModule(
  '../../src/mappings/mappingTermsResultsFromMappingResult',
  () => ({
    default: jest.fn(),
  })
);
jest.unstable_mockModule(
  '../../src/mappings/singleInputTerm/normalizedExactMapping.js',
  () => ({
    default: jest.fn(),
  })
);
jest.unstable_mockModule(
  '../../src/mappings/singleInputTerm/fuzzyMapping.js',
  () => ({
    default: jest.fn(),
  })
);
jest.unstable_mockModule(
  '../../src/mappings/mappingTerms/embeddingsCosineSimilarities',
  () => ({
    default: jest.fn(),
  })
);
jest.unstable_mockModule('../../src/mappings/mappingTerms/llmMapping', () => ({
  default: jest.fn(),
}));
jest.unstable_mockModule('../../src/mappings/mappingTerms/embedLlmMap', () => ({
  default: jest.fn(() => 'mockResult'),
}));

const { default: mappingTermsResultsFromMappingResult } = await import(
  '../../src/mappings/mappingTermsResultsFromMappingResult.js'
);
const { default: normalizedExactMapFn } = await import(
  '../../src/mappings/singleInputTerm/normalizedExactMapping.js'
);
const { default: fuzzyMapFn } = await import(
  '../../src/mappings/singleInputTerm/fuzzyMapping.js'
);
const { default: embeddingCosineSimilarities } = await import(
  '../../src/mappings/mappingTerms/embeddingsCosineSimilarities.js'
);
const { default: llmMap } = await import(
  '../../src/mappings/mappingTerms/llmMapping.js'
);
const { default: embedLlmMap } = await import(
  '../../src/mappings/mappingTerms/embedLlmMap.js'
);
const { default: MappingTermsResolver } = await import(
  '../../src/resolvers/mappingTermsResolver.js'
);

const actualDHSchemaFixture = parseDHSchemaYaml(
  'test/fixtures/dh-schemas/canada-covid19.yaml'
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

// We need to generate arbitrary slot-linked MappingTerms and DHSchema fixtures
const arbLinkedFixtures = fc.string().chain((slotName) => {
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

  const mappingTermsWithSlot = arbMappingTermsFixture.map((mappingTerms) => ({
    ...mappingTerms,
    slot: slotName,
  }));

  return fc.tuple(mappingTermsWithSlot, dhSchemaWithSlot);
});

describe('MappingTermsResolverConstructor', () => {
  // Ensure shape has not distorted after processing in constructor
  test('Arbitrary fixture instance mappingTerms has valid shape', () => {
    fc.assert(
      fc.property(
        arbLinkedFixtures,
        ([mappingTermsFixture, dhSchemaFixture]) => {
          const instance = new MappingTermsResolver(
            mappingTermsFixture,
            dhSchemaFixture
          );
          expect(() => {
            MappingTermsSchema.parse(instance.mappingTerms);
          }).not.toThrow();
        }
      ),
      { verbose: 1 }
    );
  });

  // Ensure shape has not distorted after processing in constructor
  test('Actual fixture instance mappingTerms has valid shape', () => {
    const instance = new MappingTermsResolver(
      actualMappingTermsFixture,
      actualDHSchemaFixture
    );
    expect(() => {
      MappingTermsSchema.parse(instance.mappingTerms);
    }).not.toThrow();
  });

  test('Constructor sets slotDescription correctly', () => {
    const instance = new MappingTermsResolver(
      simpleMappingTerms,
      simpleDHSchema
    );
    expect(instance.slotDescription).toEqual('Some description');
  });

  test('Constructor sets slotPermissibleVals correctly', () => {
    const instance = new MappingTermsResolver(
      simpleMappingTerms,
      simpleDHSchema
    );
    expect(instance.slotPermissibleVals).toEqual(['foo', 'bar']);
  });

  test('Constructor sets mappingRequest values correctly', () => {
    const instance = new MappingTermsResolver(
      simpleMappingTerms,
      simpleDHSchema
    );
    expect(instance.mappingRequest).toEqual({
      fieldName: 'someSlot',
      fieldDescription: 'Some description',
      inputTerms: ['apple', 'banana', 'Apple', 'BANANA', 'appl', 'bnna'],
      targetTerms: ['foo', 'bar'],
    });
  });

  test('Constructor throws if mappingTerms slot not in permissibleVals', () => {
    fc.assert(
      fc.property(
        arbLinkedFixtures,
        ([mappingTermsFixture, dhSchemaFixture]) => {
          const someMappingTermsFixture = {
            ...mappingTermsFixture,
            slot: `${mappingTermsFixture.slot}_missing`,
          };
          expect(
            () =>
              new MappingTermsResolver(someMappingTermsFixture, dhSchemaFixture)
          ).toThrow(
            `Slot "${someMappingTermsFixture.slot}" does not have an any_of ` +
              'pointing to enums in schema'
          );
        }
      ),
      { verbose: 1 }
    );
  });

  test('Constructor sets client correctly', () => {
    const instance = new MappingTermsResolver(
      simpleMappingTerms,
      simpleDHSchema
    );
    expect(instance.client).toBeInstanceOf(OpenAI);
    expect(typeof instance.client.embeddings.create).toBe('function');
  });
});

describe('MappingTermsResolver wrappers called correctly', () => {
  let instance;
  let client;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(OpenAI.prototype, 'constructor').mockReturnValue({});
    instance = new MappingTermsResolver(simpleMappingTerms, simpleDHSchema);
    client = instance.client;
  });

  test('normalizedExactMap', () => {
    normalizedExactMapFn.mockReturnValue('mockMappingResult');
    mappingTermsResultsFromMappingResult.mockReturnValue(
      'mockMappingTermsResults'
    );
    const result = instance.normalizedExactMap();
    expect(normalizedExactMapFn).toHaveBeenCalledWith(instance.mappingRequest);
    expect(mappingTermsResultsFromMappingResult).toHaveBeenCalledWith(
      instance.mappingTerms,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingTermsResults');
  });

  test('fuzzyMap', () => {
    fuzzyMapFn.mockReturnValue('mockMappingResult');
    mappingTermsResultsFromMappingResult.mockReturnValue(
      'mockMappingTermsResults'
    );
    const result = instance.fuzzyMap();
    expect(fuzzyMapFn).toHaveBeenCalledWith(instance.mappingRequest, 5);
    expect(mappingTermsResultsFromMappingResult).toHaveBeenCalledWith(
      instance.mappingTerms,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingTermsResults');
  });

  test('fuzzyMap - user specified variables', () => {
    fuzzyMapFn.mockReturnValue('mockMappingResult');
    mappingTermsResultsFromMappingResult.mockReturnValue(
      'mockMappingTermsResults'
    );
    const result = instance.fuzzyMap(3);
    expect(fuzzyMapFn).toHaveBeenCalledWith(instance.mappingRequest, 3);
    expect(mappingTermsResultsFromMappingResult).toHaveBeenCalledWith(
      instance.mappingTerms,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingTermsResults');
  });

  test('embeddingCosineSimilarities', async () => {
    embeddingCosineSimilarities.mockReturnValue('mockMappingResult');
    mappingTermsResultsFromMappingResult.mockReturnValue(
      'mockMappingTermsResults'
    );
    const result = await instance.embeddingCosineSimilarities();
    expect(embeddingCosineSimilarities).toHaveBeenCalledWith(
      instance.mappingRequest,
      client,
      {
        topN: 5,
        groupMargin: 0.1,
        minSimilarity: 0.5,
        contextWeight: 0.2,
      }
    );
    expect(mappingTermsResultsFromMappingResult).toHaveBeenCalledWith(
      instance.mappingTerms,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingTermsResults');
  });

  test('embeddingCosineSimilarities - user specified variables', async () => {
    embeddingCosineSimilarities.mockReturnValue('mockMappingResult');
    mappingTermsResultsFromMappingResult.mockReturnValue(
      'mockMappingTermsResults'
    );
    const result = await instance.embeddingCosineSimilarities({
      topN: 10,
      groupMargin: 0.2,
      minSimilarity: 1,
      contextWeight: 0.4,
    });
    expect(embeddingCosineSimilarities).toHaveBeenCalledWith(
      instance.mappingRequest,
      client,
      {
        topN: 10,
        groupMargin: 0.2,
        minSimilarity: 1,
        contextWeight: 0.4,
      }
    );
    expect(mappingTermsResultsFromMappingResult).toHaveBeenCalledWith(
      instance.mappingTerms,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingTermsResults');
  });

  test('llmMap', async () => {
    llmMap.mockReturnValue('mockMappingResult');
    mappingTermsResultsFromMappingResult.mockReturnValue(
      'mockMappingTermsResults'
    );
    const result = await instance.llmMap();
    expect(llmMap).toHaveBeenCalledWith(instance.mappingRequest, client, {
      topN: 5,
      batchSize: 50,
      samplesPerBatch: 3,
      concurrency: 15,
    });
    expect(mappingTermsResultsFromMappingResult).toHaveBeenCalledWith(
      instance.mappingTerms,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingTermsResults');
  });

  test('llmMap - user specified variables', async () => {
    llmMap.mockReturnValue('mockMappingResult');
    mappingTermsResultsFromMappingResult.mockReturnValue(
      'mockMappingTermsResults'
    );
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
    expect(mappingTermsResultsFromMappingResult).toHaveBeenCalledWith(
      instance.mappingTerms,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingTermsResults');
  });

  test('embedLlmMap', async () => {
    embedLlmMap.mockReturnValue('mockMappingResult');
    mappingTermsResultsFromMappingResult.mockReturnValue(
      'mockMappingTermsResults'
    );
    const result = await instance.embedLlmMap();
    expect(embedLlmMap).toHaveBeenCalledWith(instance.mappingRequest, client, {
      topN: 10,
      topK: 10,
      minSimilarity: 0.5,
      contextWeight: 0.2,
      confidenceGroupMargin: 0.1,
      batchSize: 50,
      samplesPerBatch: 3,
      concurrency: 15,
    });
    expect(mappingTermsResultsFromMappingResult).toHaveBeenCalledWith(
      instance.mappingTerms,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingTermsResults');
  });

  test('embedLlmMap - user specified variables', async () => {
    embedLlmMap.mockReturnValue('mockMappingResult');
    mappingTermsResultsFromMappingResult.mockReturnValue(
      'mockMappingTermsResults'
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
    expect(mappingTermsResultsFromMappingResult).toHaveBeenCalledWith(
      instance.mappingTerms,
      'mockMappingResult'
    );
    expect(result).toBe('mockMappingTermsResults');
  });
});
