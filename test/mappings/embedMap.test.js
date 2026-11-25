import { ZodError } from 'zod';
import fc from 'fast-check';
import { expect, jest } from '@jest/globals';
import { arbString } from '../fixtures/sharedFixtures.js';

jest.unstable_mockModule('compute-cosine-similarity', () => ({
  default: jest.fn(),
}));

const {
  computeSimilarities,
  contextualizeEmbeddings,
  embedTerms,
  getEmbeddableTerms,
  reconstructEmbeddings,
  requestEmbeddingsInBatches,
  validateEmbeddings,
  default: embedMap,
} = await import('../../src/mappings/embedMap.js');

const { default: similarity } = await import('compute-cosine-similarity');

jest.unstable_unmockModule('compute-cosine-similarity');
const { default: originalSimilarity } = await import(
  'compute-cosine-similarity'
);

const mockEmbeddingsModel = 'test-embedding-model';

describe('getEmbeddableTerms', () => {
  test('Pseudo-oracle', () => {
    const arbTerms = fc.array(arbString);
    fc.assert(
      fc.property(arbTerms, (terms) => {
        const expected = [];
        for (let i = 0; i < terms.length; i += 1) {
          const term = terms[i];
          if (term.trim().length > 0) {
            expected.push({ index: i, term });
          }
        }
        const result = getEmbeddableTerms(terms);
        expect(expected).toStrictEqual(result);
      })
    );
  });

  test('filters empty and whitespace-only terms', () => {
    expect(getEmbeddableTerms(['apple', '', '   ', 'banana'])).toStrictEqual([
      { index: 0, term: 'apple' },
      { index: 3, term: 'banana' },
    ]);
  });

  test('preserves original terms and duplicate indices', () => {
    expect(getEmbeddableTerms([' apple ', 'apple', 'apple'])).toStrictEqual([
      { index: 0, term: ' apple ' },
      { index: 1, term: 'apple' },
      { index: 2, term: 'apple' },
    ]);
  });

  test('returns empty array when no terms are embeddable', () => {
    expect(getEmbeddableTerms(['', ' ', '\t'])).toStrictEqual([]);
  });
});

describe('validateEmbeddings', () => {
  test('returns valid embeddings', () => {
    const embeddings = [
      [0.1, 0.2, 0.3],
      [0.4, 0.5, 0.6],
    ];
    expect(validateEmbeddings(embeddings, 2)).toStrictEqual(embeddings);
  });

  test('accepts an empty list when expected length is zero', () => {
    expect(validateEmbeddings([], 0)).toStrictEqual([]);
  });

  test('throws if number of embeddings differs from expected length', () => {
    const embeddings = [
      [0.1, 0.2],
      [0.3, 0.4],
    ];
    expect(() => validateEmbeddings(embeddings, 3)).toThrow(ZodError);
  });

  test('throws if an embedding is empty', () => {
    const embeddings = [[0.1, 0.2], []];
    expect(() => validateEmbeddings(embeddings, 2)).toThrow(ZodError);
  });

  test('throws if embeddings have inconsistent dimensions', () => {
    const embeddings = [
      [0.1, 0.2, 0.3],
      [0.4, 0.5],
    ];
    expect(() => validateEmbeddings(embeddings, 2)).toThrow(ZodError);
  });

  test.each([NaN, Infinity, -Infinity])(
    'throws if an embedding contains non-finite value %s',
    (value) => {
      const embeddings = [[0.1, value, 0.3]];
      expect(() => validateEmbeddings(embeddings, 1)).toThrow(ZodError);
    }
  );
});

describe('requestEmbeddingsInBatches', () => {
  let mockClient;

  beforeEach(() => {
    mockClient = {
      embeddings: {
        create: jest.fn(),
      },
    };
  });

  test('returns embeddings for a single batch', async () => {
    const terms = ['apple', 'banana'];
    const fakeEmbeddings = [
      [0.1, 0.2, 0.3],
      [0.4, 0.5, 0.6],
    ];
    mockClient.embeddings.create.mockResolvedValue({
      data: fakeEmbeddings.map((embedding) => ({ embedding })),
    });
    const result = await requestEmbeddingsInBatches(
      terms,
      mockClient,
      mockEmbeddingsModel,
      10
    );
    expect(mockClient.embeddings.create).toHaveBeenCalledTimes(1);
    expect(mockClient.embeddings.create).toHaveBeenCalledWith({
      model: mockEmbeddingsModel,
      input: terms,
    });
    expect(result).toStrictEqual(fakeEmbeddings);
  });

  test('requests each batch and preserves embedding order', async () => {
    const terms = ['a', 'b', 'c', 'd'];
    mockClient.embeddings.create
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            setTimeout(
              () =>
                resolve({
                  data: [{ embedding: [1] }, { embedding: [2] }],
                }),
              10
            );
          })
      )
      .mockResolvedValueOnce({
        data: [{ embedding: [3] }, { embedding: [4] }],
      });
    const result = await requestEmbeddingsInBatches(
      terms,
      mockClient,
      mockEmbeddingsModel,
      2
    );
    expect(mockClient.embeddings.create).toHaveBeenCalledTimes(2);
    expect(mockClient.embeddings.create).toHaveBeenNthCalledWith(1, {
      model: mockEmbeddingsModel,
      input: ['a', 'b'],
    });
    expect(mockClient.embeddings.create).toHaveBeenNthCalledWith(2, {
      model: mockEmbeddingsModel,
      input: ['c', 'd'],
    });
    expect(result).toStrictEqual([[1], [2], [3], [4]]);
  });

  test('handles empty input', async () => {
    const result = await requestEmbeddingsInBatches(
      [],
      mockClient,
      mockEmbeddingsModel,
      10
    );
    expect(result).toStrictEqual([]);
    expect(mockClient.embeddings.create).not.toHaveBeenCalled();
  });

  test('throws if API returns an unexpected number of embeddings', async () => {
    const terms = ['apple', 'banana'];
    mockClient.embeddings.create.mockResolvedValue({
      data: [{ embedding: [0.1, 0.2, 0.3] }],
    });
    await expect(
      requestEmbeddingsInBatches(terms, mockClient, mockEmbeddingsModel, 10)
    ).rejects.toThrow(ZodError);
  });
});

describe('reconstructEmbeddings', () => {
  test('Pseudo-oracle', () => {
    const arbParams = fc
      .record({
        numTerms: fc.integer({ min: 0, max: 10 }),
        embeddingDim: fc.integer({ min: 1, max: 10 }),
      })
      .chain(({ numTerms, embeddingDim }) => {
        const arbIndices = fc.uniqueArray(
          // Avoid max === -1
          fc.integer({ min: 0, max: Math.max(numTerms - 1, 0) }),
          {
            minLength: 0,
            maxLength: numTerms,
          }
        );
        return arbIndices.chain((generatedIndices) => {
          const indices = generatedIndices.sort((a, b) => a - b);
          return fc.record({
            embeddableTerms: fc.tuple(
              ...indices.map((index) =>
                fc.record({
                  index: fc.constant(index),
                  term: arbString,
                })
              )
            ),
            termEmbeddings: fc.array(
              fc.array(fc.float({ min: -1, max: 1, noNaN: true }), {
                minLength: embeddingDim,
                maxLength: embeddingDim,
              }),
              {
                minLength: indices.length,
                maxLength: indices.length,
              }
            ),
            numTerms: fc.constant(numTerms),
          });
        });
      });
    fc.assert(
      fc.property(
        arbParams,
        ({ embeddableTerms, termEmbeddings, numTerms }) => {
          let embeddingDim = 1536;
          if (termEmbeddings.length > 0) {
            embeddingDim = termEmbeddings[0].length;
          }
          const expected = [];
          for (let i = 0; i < numTerms; i += 1) {
            expected.push(Array(embeddingDim).fill(0));
          }
          for (let i = 0; i < embeddableTerms.length; i += 1) {
            const { index } = embeddableTerms[i];
            expected[index] = termEmbeddings[i];
          }
          const result = reconstructEmbeddings(
            embeddableTerms,
            termEmbeddings,
            numTerms
          );
          expect(expected).toStrictEqual(result);
        }
      )
    );
  });

  test('reconstructs embeddings in their original positions', () => {
    const embeddableTerms = [
      { index: 0, term: 'apple' },
      { index: 2, term: 'banana' },
    ];
    const termEmbeddings = [
      [1, 2],
      [3, 4],
    ];
    expect(
      reconstructEmbeddings(embeddableTerms, termEmbeddings, 3)
    ).toStrictEqual([
      [1, 2],
      [0, 0],
      [3, 4],
    ]);
  });

  test('uses zero vectors when no terms were embedded', () => {
    const result = reconstructEmbeddings([], [], 2);
    expect(result).toStrictEqual([Array(1536).fill(0), Array(1536).fill(0)]);
  });

  test('handles an empty original term list', () => {
    expect(reconstructEmbeddings([], [], 0)).toStrictEqual([]);
  });
});

describe('embedTerms', () => {
  let mockClient;

  beforeEach(() => {
    mockClient = {
      embeddings: {
        create: jest.fn(),
      },
    };
  });

  test('returns embeddings corresponding to input terms', async () => {
    const terms = ['apple', 'banana'];
    const fakeEmbeddings = [
      [0.1, 0.2, 0.3],
      [0.4, 0.5, 0.6],
    ];
    mockClient.embeddings.create.mockResolvedValue({
      data: fakeEmbeddings.map((embedding) => ({ embedding })),
    });
    const result = await embedTerms(terms, mockClient, mockEmbeddingsModel);
    expect(result).toStrictEqual(fakeEmbeddings);
  });

  test('handles non-embeddable terms', async () => {
    const terms = ['apple', '', '  ', 'banana'];
    const fakeEmbeddings = [
      [0.1, 0.2, 0.3],
      [0.4, 0.5, 0.6],
    ];
    mockClient.embeddings.create.mockResolvedValue({
      data: fakeEmbeddings.map((embedding) => ({ embedding })),
    });
    const result = await embedTerms(terms, mockClient, mockEmbeddingsModel);
    expect(mockClient.embeddings.create).toHaveBeenCalledWith({
      model: mockEmbeddingsModel,
      input: ['apple', 'banana'],
    });
    expect(result).toStrictEqual([
      fakeEmbeddings[0],
      [0, 0, 0],
      [0, 0, 0],
      fakeEmbeddings[1],
    ]);
  });

  test('handles empty input', async () => {
    const result = await embedTerms([], mockClient, mockEmbeddingsModel);

    expect(result).toStrictEqual([]);
    expect(mockClient.embeddings.create).not.toHaveBeenCalled();
  });
});

describe('contextualizeEmbeddings', () => {
  test('Pseudo-oracle', () => {
    const arbEmbeddings = fc.integer({ min: 1, max: 10 }).chain((dim) =>
      fc.record({
        inputEmbeddings: fc.array(
          fc.array(fc.float({ min: -1, max: 1, noNaN: true }), {
            minLength: dim,
            maxLength: dim,
          })
        ),
        descriptionEmbedding: fc.array(
          fc.float({ min: -1, max: 1, noNaN: true }),
          {
            minLength: dim,
            maxLength: dim,
          }
        ),
      })
    );
    const arbContextWeight = fc.float({ min: 0, max: 1, noNaN: true });
    fc.assert(
      fc.property(
        arbEmbeddings,
        arbContextWeight,
        ({ inputEmbeddings, descriptionEmbedding }, contextWeight) => {
          const numEmbeddings = inputEmbeddings.length;
          const embeddingDim = descriptionEmbedding.length;
          const expected = Array(numEmbeddings);
          for (let i = 0; i < numEmbeddings; i += 1) {
            const inputEmbedding = inputEmbeddings[i];
            expected[i] = Array(embeddingDim);
            for (let j = 0; j < embeddingDim; j += 1) {
              const a = 1 - contextWeight;
              const b = a * inputEmbedding[j];
              const c = contextWeight * descriptionEmbedding[j];
              expected[i][j] = b + c;
            }
          }
          const result = contextualizeEmbeddings(
            inputEmbeddings,
            descriptionEmbedding,
            contextWeight
          );
          expect(expected).toStrictEqual(result);
        }
      )
    );
  });

  test('blends input and description embeddings', () => {
    expect(contextualizeEmbeddings([[1, 3]], [3, 1], 0.5)).toStrictEqual([
      [2, 2],
    ]);
  });

  test('contextWeight = 0 returns input embeddings unchanged', () => {
    const inputEmbeddings = [
      [1, 2],
      [3, 4],
    ];
    const descriptionEmbedding = [9, 9];
    expect(
      contextualizeEmbeddings(inputEmbeddings, descriptionEmbedding, 0)
    ).toStrictEqual(inputEmbeddings);
  });

  test('contextWeight = 1 returns description embedding for each input', () => {
    const inputEmbeddings = [
      [1, 2],
      [3, 4],
    ];
    const descriptionEmbedding = [9, 8];
    expect(
      contextualizeEmbeddings(inputEmbeddings, descriptionEmbedding, 1)
    ).toStrictEqual([
      [9, 8],
      [9, 8],
    ]);
  });
});

describe('computeSimilarities', () => {
  const termEmbedding = [1, 2, 3];
  const targetTerms = ['apple', 'banana', 'cherry'];
  const targetTermEmbeddings = [
    [0.1, 0.2, 0.3],
    [0.4, 0.5, 0.6],
    [0.7, 0.8, 0.9],
  ];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('returns expected candidate scores', () => {
    similarity
      .mockReturnValueOnce(0.1)
      .mockReturnValueOnce(0.5)
      .mockReturnValueOnce(0.3);
    const result = computeSimilarities(
      termEmbedding,
      targetTerms,
      targetTermEmbeddings
    );
    expect(result).toStrictEqual({
      apple: 0.1,
      banana: 0.5,
      cherry: 0.3,
    });
    expect(similarity).toHaveBeenCalledTimes(3);
  });

  test('handles empty target terms', () => {
    const result = computeSimilarities(termEmbedding, [], []);
    expect(result).toStrictEqual({});
    expect(similarity).not.toHaveBeenCalled();
  });

  test('passes correct arguments to similarity', () => {
    similarity.mockReturnValue(0.99);
    computeSimilarities(termEmbedding, targetTerms, targetTermEmbeddings);
    expect(similarity).toHaveBeenNthCalledWith(
      1,
      termEmbedding,
      targetTermEmbeddings[0]
    );
    expect(similarity).toHaveBeenNthCalledWith(
      2,
      termEmbedding,
      targetTermEmbeddings[1]
    );
    expect(similarity).toHaveBeenNthCalledWith(
      3,
      termEmbedding,
      targetTermEmbeddings[2]
    );
  });
});

describe('embedMap', () => {
  const baseMappingRequest = {
    fieldName: 'someField',
    fieldDescription: 'A simple description',
    inputTerms: [],
    targetTerms: [],
  };
  let mockClient;

  beforeEach(() => {
    jest.clearAllMocks();
    mockClient = { embeddings: { create: jest.fn() } };
    similarity.mockImplementation((a, b) => originalSimilarity(a, b));
    // Provide a stub implementation that returns an empty embedding.
    // Otherwise, will run into undefined error for some tests where
    // implementation not otherwise required.
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map(() => ({ embedding: [0] })),
    }));
  });

  test('returns correct top matches', async () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['apple', 'grapple'],
      targetTerms: ['apple', 'banana', 'grape'],
    };
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({
        embedding: [...term].map((char) => char.charCodeAt(0)).slice(0, 3),
      })),
    }));
    const result = await embedMap(
      mappingRequest,
      mockClient,
      mockEmbeddingsModel,
      {
        topN: 2,
        groupMargin: 0,
        minSimilarity: 0,
        contextWeight: 0,
      }
    );
    expect(result).toStrictEqual({
      apple: ['apple', 'banana'],
      grapple: ['grape', 'apple'],
    });
  });

  test('handles empty input terms', async () => {
    const mappingRequest = {
      ...baseMappingRequest,
      targetTerms: ['apple', 'banana'],
    };
    const result = await embedMap(
      mappingRequest,
      mockClient,
      mockEmbeddingsModel
    );
    expect(result).toStrictEqual({});
  });

  test('handles empty target terms', async () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['apple'],
      targetTerms: [],
    };
    const result = await embedMap(
      mappingRequest,
      mockClient,
      mockEmbeddingsModel
    );
    expect(result).toStrictEqual({ apple: [] });
  });

  test('propagates embedTerms errors', async () => {
    mockClient.embeddings.create.mockImplementation(() => {
      throw new Error('embedding failed');
    });
    await expect(
      embedMap(baseMappingRequest, mockClient, mockEmbeddingsModel)
    ).rejects.toThrow('embedding failed');
  });

  test('propagates computeSimilarities single term error', async () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['apple', 'banana'],
      targetTerms: ['apple', 'banana'],
    };
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({
        embedding: [term.length, term.length + 1, term.length + 2],
      })),
    }));
    similarity.mockImplementation((a, b) => {
      if (a[0] === 'banana'.length) {
        throw new Error('banana failed');
      }
      return originalSimilarity(a, b);
    });
    await expect(
      embedMap(mappingRequest, mockClient, mockEmbeddingsModel, {
        topN: 1,
        groupMargin: 0.1,
        minSimilarity: 0.1,
        contextWeight: 0,
      })
    ).rejects.toThrow('banana failed');
  });

  test('handles topN = 0', async () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['apple'],
      targetTerms: ['apple', 'banana'],
    };
    const result = await embedMap(
      mappingRequest,
      mockClient,
      mockEmbeddingsModel,
      { topN: 0 }
    );
    expect(result).toStrictEqual({ apple: [] });
  });

  test('groups candidates within margin', async () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['apple'],
      targetTerms: ['apple', 'applf', 'applg', 'banana'],
    };
    const embeddings = {
      apple: [1, 0, 0],
      applf: [2, 0, 0],
      applg: [3, 0, 0],
      banana: [4, 0, 0],
    };
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({
        embedding: embeddings[term] ?? [0, 0, 0],
      })),
    }));
    similarity.mockImplementation((a, b) => {
      const scores = {
        1: 0.951,
        2: 0.95,
        3: 0.949,
        4: 0.7,
      };
      return scores[b[0]];
    });
    const result = await embedMap(
      mappingRequest,
      mockClient,
      mockEmbeddingsModel,
      {
        topN: 3,
        groupMargin: 0.02,
      }
    );
    expect(result).toStrictEqual({
      apple: ['apple', 'applf', 'applg'],
    });
  });

  test('filters out values below the min similarity', async () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['apple'],
      targetTerms: ['apple', 'banana', 'grape'],
    };
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({ embedding: term === 'apple' ? [0] : [1] })),
    }));
    similarity.mockImplementation((a, b) => (b[0] === 0 ? 0.9 : 0.5));
    const result = await embedMap(
      mappingRequest,
      mockClient,
      mockEmbeddingsModel,
      {
        topN: 3,
        groupMargin: 0.01,
        minSimilarity: 0.8,
      }
    );
    expect(result).toStrictEqual({
      apple: ['apple'],
    });
  });

  test('returns empty list if all values below min similarity', async () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['pear'],
      targetTerms: ['apple', 'banana'],
    };
    similarity.mockReturnValue(0.5);
    const result = await embedMap(
      mappingRequest,
      mockClient,
      mockEmbeddingsModel,
      {
        topN: 3,
        groupMargin: 0.01,
        minSimilarity: 0.8,
      }
    );
    expect(result).toStrictEqual({
      pear: [],
    });
  });

  test('respects min similarity for multiple terms', async () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['apple', 'grape'],
      targetTerms: ['apple', 'banana', 'grape'],
    };
    const termEmbeddingsObj = {
      apple: [0],
      banana: [1],
      grape: [2],
      'A simple description': [0],
    };
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({ embedding: termEmbeddingsObj[term] })),
    }));
    similarity.mockImplementation((a, b) => {
      // apple and apple
      if (a[0] === 0 && b[0] === 0) return 0.9;
      // apple and grape
      if (a[0] === 0 && b[0] === 2) return 0.85;
      // grape and apple
      if (a[0] === 2 && b[0] === 0) return 0.85;
      // grape and grape
      if (a[0] === 2 && b[0] === 2) return 0.87;
      // others
      return 0.4;
    });
    const result = await embedMap(
      mappingRequest,
      mockClient,
      mockEmbeddingsModel,
      {
        topN: 3,
        groupMargin: 0.01,
        minSimilarity: 0.8,
        contextWeight: 0,
      }
    );
    expect(result.apple).toStrictEqual(['apple', 'grape']);
    expect(result.grape).toStrictEqual(['grape', 'apple']);
  });

  test('contextWeight affects term ranking', async () => {
    const mappingRequest = {
      ...baseMappingRequest,
      fieldDescription: 'Field description',
      inputTerms: ['previous infection'],
      targetTerms: ['Prior infection', 'No prior infection'],
    };
    const embeddingMap = {
      // Closer to 'prior infection'
      'previous infection': [1, 0.5],
      'prior infection': [1, 0],
      'no prior infection': [0, 1],
      // Field description not normalized
      // Should move 'previous infection' closer to 'no prior infection'
      'Field description': [0.1, 0.9],
    };
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({ embedding: embeddingMap[term] })),
    }));
    const lowContext = await embedMap(
      mappingRequest,
      mockClient,
      mockEmbeddingsModel,
      {
        topN: 1,
        groupMargin: 0,
        minSimilarity: 0,
        contextWeight: 0.1,
      }
    );
    expect(lowContext['previous infection']).toStrictEqual(['Prior infection']);
    const highContext = await embedMap(
      mappingRequest,
      mockClient,
      mockEmbeddingsModel,
      {
        topN: 1,
        groupMargin: 0,
        minSimilarity: 0,
        contextWeight: 0.9,
      }
    );
    expect(highContext['previous infection']).not.toStrictEqual([
      'Prior infection',
    ]);
  });

  test('contextWeight does not break empty term handling', async () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: [''],
      targetTerms: ['apple', 'banana'],
    };
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map(() => ({ embedding: Array(1536).fill(1) })),
    }));
    const result = await embedMap(
      mappingRequest,
      mockClient,
      mockEmbeddingsModel,
      {
        topN: 2,
        groupMargin: 0,
        minSimilarity: 0,
        contextWeight: 0.5,
      }
    );
    expect(result).toStrictEqual({
      '': ['apple', 'banana'],
    });
  });

  test('Different terms == different outputs with contextWeight', async () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['apple', 'banana'],
      targetTerms: ['apple', 'banana', 'grape'],
    };
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => {
        if (term === 'apple') {
          return { embedding: [1, 0] };
        }
        if (term === 'banana') {
          return { embedding: [0, 1] };
        }
        return { embedding: [0, 0] };
      }),
    }));
    const result = await embedMap(
      mappingRequest,
      mockClient,
      mockEmbeddingsModel,
      {
        topN: 2,
        groupMargin: 0,
        minSimilarity: 0,
        contextWeight: 0.3,
      }
    );
    expect(result.apple[0]).toBe('apple');
    expect(result.banana[0]).toBe('banana');
  });

  test('Uses the specified embedding model for all requests', async () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['apple'],
      targetTerms: ['banana'],
    };
    await embedMap(mappingRequest, mockClient, mockEmbeddingsModel);
    expect(mockClient.embeddings.create).toHaveBeenCalledTimes(3);
    mockClient.embeddings.create.mock.calls.forEach(([request]) => {
      expect(request.model).toBe(mockEmbeddingsModel);
    });
  });
});
