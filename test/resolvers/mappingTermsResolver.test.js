import { jest } from '@jest/globals';
import fc from 'fast-check';
import { OpenAI } from 'openai';
import {
  arbDHSchemaSchemaFixture,
  actualMappingTermsFixture,
  arbMappingTermsFixture,
  simpleMappingTerms,
} from '../fixtures/sharedFixtures';
import MappingTermsSchema from '../../src/schemas/mappingTermsSchema.zod';
import fuzzyMapFn from '../../src/mappings/singleInputTerm/fuzzyMapping';
import normalizedExactMapFn from '../../src/mappings/singleInputTerm/normalizedExactMapping';
import parseDHSchemaYaml from '../../src/parsers/dhSchemaYamlParser';

jest.unstable_mockModule('../../src/mappings/mappingTerms/mapBatch', () => ({
  default: jest.fn(),
}));
jest.unstable_mockModule(
  '../../src/mappings/mappingTerms/embeddingsCosineSimilarities',
  () => ({
    default: jest.fn(() => 'mockResult'),
  })
);
jest.unstable_mockModule('../../src/mappings/mappingTerms/llmMapping', () => ({
  default: jest.fn(() => 'mockResult'),
}));
jest.unstable_mockModule(
  '../../src/mappings/mappingTerms/hybridEmbeddingLlmMap',
  () => ({
    default: jest.fn(() => 'mockResult'),
    embedLlmMap: jest.fn(() => 'mockResult'),
  })
);

const { default: mapBatch } = await import(
  '../../src/mappings/mappingTerms/mapBatch'
);
const { default: embeddingCosineSimilarities } = await import(
  '../../src/mappings/mappingTerms/embeddingsCosineSimilarities'
);
const { default: llmMap } = await import(
  '../../src/mappings/mappingTerms/llmMapping'
);
const { default: hybridEmbeddingLlmMap, embedLlmMap } = await import(
  '../../src/mappings/mappingTerms/hybridEmbeddingLlmMap'
);
const { default: MappingTermsResolver } = await import(
  '../../src/resolvers/mappingTermsResolver'
);

const actualDHSchemaFixture = parseDHSchemaYaml(
  'test/fixtures/dh-schemas/canada-covid19.yaml'
);

const simpleDHSchema = {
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
  let slotDescription;
  let slotPermissibleVals;
  let client;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(OpenAI.prototype, 'constructor').mockReturnValue({});
    instance = new MappingTermsResolver(simpleMappingTerms, simpleDHSchema);
    slotDescription = instance.slotDescription;
    slotPermissibleVals = instance.slotPermissibleVals;
    client = instance.client;
  });

  test('normalizedExactMap', () => {
    instance.normalizedExactMap();
    expect(mapBatch).toHaveBeenCalledWith(
      expect.any(Function),
      simpleMappingTerms
    );
    const output = mapBatch.mock.calls[0][0]('someInput');
    expect(output).toEqual([
      normalizedExactMapFn('someInput', slotPermissibleVals),
    ]);
  });

  test('fuzzyMap', () => {
    instance.fuzzyMap();
    expect(mapBatch).toHaveBeenCalledWith(
      // First argument of mapBatch in fuzzyMap (the callback function)
      expect.any(Function),
      // Second argument of mapBatch
      simpleMappingTerms
    );
    /**
     * Extract the callback function that fuzzyMap passed to mapBatch
     *  .calls[0] - first time mapBatch was called in the test
     *  [0]       - mapBatch first argument (the callback function)
     * Run the callback function with 'someInput'
     */
    const output = mapBatch.mock.calls[0][0]('someInput');
    // fuzzyMap default topN = 5
    expect(output).toEqual(fuzzyMapFn('someInput', slotPermissibleVals, 5));
  });

  test('fuzzyMap - user specified variables', () => {
    // specify topN = 3
    instance.fuzzyMap(3);
    expect(mapBatch).toHaveBeenCalledWith(
      expect.any(Function),
      simpleMappingTerms
    );
    // Extract the callback function passed to mapBatch and run it
    const output = mapBatch.mock.calls[0][0]('someInput');
    // expect specified topN = 3
    expect(output).toEqual(fuzzyMapFn('someInput', slotPermissibleVals, 3));
  });

  test('embeddingCosineSimilarities', () => {
    const result = instance.embeddingCosineSimilarities();
    expect(embeddingCosineSimilarities).toHaveBeenCalledWith(
      simpleMappingTerms,
      slotPermissibleVals,
      slotDescription,
      client,
      5, // default topN set in mappingTermsResolver.js
      0.1, // bucketMargin
      0.5, // minSimilarity
      0.2 // contextWeight
    );
    expect(result).toBe('mockResult');
  });

  test('embeddingCosineSimilarities - user specified variables', () => {
    const result = instance.embeddingCosineSimilarities(10, 0.2, 1, 0.4);
    expect(embeddingCosineSimilarities).toHaveBeenCalledWith(
      simpleMappingTerms,
      slotPermissibleVals,
      slotDescription,
      client,
      10, // topN
      0.2, // bucketMargin
      1, // minSimilarity
      0.4 // contextWeight
    );
    expect(result).toBe('mockResult');
  });

  test('llmMap', () => {
    const result = instance.llmMap(); // no topN passed
    expect(llmMap).toHaveBeenCalledWith(
      simpleMappingTerms,
      slotPermissibleVals,
      slotDescription,
      client,
      5 // default topN set in mappingTermsResolver.js
    );
    expect(result).toBe('mockResult');
  });

  test('llmMap - user specified variables', () => {
    const result = instance.llmMap(10); // specify topN = 10
    expect(llmMap).toHaveBeenCalledWith(
      simpleMappingTerms,
      slotPermissibleVals,
      slotDescription,
      client,
      10 // expect specified topN
    );
    expect(result).toBe('mockResult');
  });

  test('hybridEmbeddingLlmMap', () => {
    const result = instance.hybridEmbeddingLlmMap(10, 40, 1, 0.4);
    expect(hybridEmbeddingLlmMap).toHaveBeenCalledWith(
      simpleMappingTerms,
      slotPermissibleVals,
      slotDescription,
      client,
      10,
      40,
      1,
      0.4
    );
    expect(result).toBe('mockResult');
  });

  test('hybridEmbeddingLlmMap - user specified variables', () => {
    const result = instance.hybridEmbeddingLlmMap();
    expect(hybridEmbeddingLlmMap).toHaveBeenCalledWith(
      simpleMappingTerms,
      slotPermissibleVals,
      slotDescription,
      client,
      5,
      20,
      0.3,
      0.2
    );
    expect(result).toBe('mockResult');
  });

  test('embedLlmMap', () => {
    const result = instance.embedLlmMap(10, 40, 1, 0.4, 0.2);
    expect(embedLlmMap).toHaveBeenCalledWith(
      simpleMappingTerms,
      slotPermissibleVals,
      slotDescription,
      client,
      10,
      40,
      1,
      0.4,
      0.2
    );
    expect(result).toBe('mockResult');
  });

  test('embedLlmMap - user specified variables', () => {
    const result = instance.embedLlmMap();
    expect(embedLlmMap).toHaveBeenCalledWith(
      simpleMappingTerms,
      slotPermissibleVals,
      slotDescription,
      client,
      20,
      20,
      0.5,
      0.2,
      0.3
    );
    expect(result).toBe('mockResult');
  });
});
