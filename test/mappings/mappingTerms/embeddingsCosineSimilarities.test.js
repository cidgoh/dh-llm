import { ZodError } from 'zod';
import fc from 'fast-check';
import { expect, jest } from '@jest/globals';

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
  groupSimilaritiesByMargin,
  rankSimilarities,
  validateEmbeddings,
  default: embeddingCosineSimilarities,
} = await import(
  '../../../src/mappings/mappingTerms/embeddingsCosineSimilarities.js'
);

const { default: similarity } = await import('compute-cosine-similarity');

jest.unstable_unmockModule('compute-cosine-similarity');
const { default: originalSimilarity } = await import(
  'compute-cosine-similarity'
);

describe('getEmbeddableTerms', () => {
  test('Pseudo-oracle', () => {
    const arbTerms = fc.array(fc.string());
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
    const result = await requestEmbeddingsInBatches(terms, mockClient, 10);
    expect(mockClient.embeddings.create).toHaveBeenCalledTimes(1);
    expect(mockClient.embeddings.create).toHaveBeenCalledWith({
      model: 'text-embedding-3-small',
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
    const result = await requestEmbeddingsInBatches(terms, mockClient, 2);
    expect(mockClient.embeddings.create).toHaveBeenCalledTimes(2);
    expect(mockClient.embeddings.create).toHaveBeenNthCalledWith(1, {
      model: 'text-embedding-3-small',
      input: ['a', 'b'],
    });
    expect(mockClient.embeddings.create).toHaveBeenNthCalledWith(2, {
      model: 'text-embedding-3-small',
      input: ['c', 'd'],
    });
    expect(result).toStrictEqual([[1], [2], [3], [4]]);
  });

  test('handles empty input', async () => {
    const result = await requestEmbeddingsInBatches([], mockClient, 10);
    expect(result).toStrictEqual([]);
    expect(mockClient.embeddings.create).not.toHaveBeenCalled();
  });

  test('throws if API returns an unexpected number of embeddings', async () => {
    const terms = ['apple', 'banana'];
    mockClient.embeddings.create.mockResolvedValue({
      data: [{ embedding: [0.1, 0.2, 0.3] }],
    });
    await expect(
      requestEmbeddingsInBatches(terms, mockClient, 10)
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
                  term: fc.string(),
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
    // Mock OpenAI client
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
    const result = await embedTerms(terms, mockClient);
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
    const result = await embedTerms(terms, mockClient);
    expect(mockClient.embeddings.create).toHaveBeenCalledWith({
      model: 'text-embedding-3-small',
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
    const result = await embedTerms([], mockClient);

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
  const slotPermissibleVals = ['apple', 'banana', 'cherry'];
  const slotPermissibleValsEmbeddings = [
    [0.1, 0.2, 0.3],
    [0.4, 0.5, 0.6],
    [0.7, 0.8, 0.9],
  ];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('returns expected values', () => {
    similarity
      .mockReturnValueOnce(0.1)
      .mockReturnValueOnce(0.5)
      .mockReturnValueOnce(0.3);
    const result = computeSimilarities(
      termEmbedding,
      slotPermissibleVals,
      slotPermissibleValsEmbeddings,
      false
    );
    expect(result).toEqual([
      { value: 'apple', score: 0.1 },
      { value: 'banana', score: 0.5 },
      { value: 'cherry', score: 0.3 },
    ]);
    expect(similarity).toHaveBeenCalledTimes(3);
  });

  test('handles empty inputs gracefully', () => {
    similarity.mockReturnValue(0.42);
    const result = computeSimilarities([], [], [], true);
    expect(result).toEqual([]);
    expect(similarity).not.toHaveBeenCalled();
  });

  test('passes correct arguments to similarity', () => {
    similarity.mockReturnValue(0.99);
    computeSimilarities(
      termEmbedding,
      slotPermissibleVals,
      slotPermissibleValsEmbeddings,
      false
    );
    expect(similarity).toHaveBeenNthCalledWith(
      1,
      termEmbedding,
      slotPermissibleValsEmbeddings[0]
    );
    expect(similarity).toHaveBeenNthCalledWith(
      2,
      termEmbedding,
      slotPermissibleValsEmbeddings[1]
    );
    expect(similarity).toHaveBeenNthCalledWith(
      3,
      termEmbedding,
      slotPermissibleValsEmbeddings[2]
    );
  });
});

describe('groupSimilaritiesByMargin', () => {
  test('Pseudo-oracle', () => {
    const arbSimilarities = fc
      .array(
        fc.record({
          value: fc.string(),
          score: fc.float({
            min: -1,
            max: 1,
            noNaN: true,
          }),
        })
      )
      .map((similarities) => similarities.sort((a, b) => b.score - a.score));
    const arbMargin = fc.float({
      min: 0,
      max: 2,
      noNaN: true,
    });
    fc.assert(
      fc.property(arbSimilarities, arbMargin, (similarities, margin) => {
        const expected = [];
        let bucket = [];
        const effectiveMargin = margin + Number.EPSILON;
        for (let i = 0; i < similarities.length; i += 1) {
          const thisSimilarity = similarities[i];
          if (bucket.length === 0) {
            bucket.push(thisSimilarity);
          } else {
            const prevSimilarity = bucket[bucket.length - 1];
            if (prevSimilarity.score - thisSimilarity.score > effectiveMargin) {
              expected.push(bucket);
              bucket = [thisSimilarity];
            } else {
              bucket.push(thisSimilarity);
            }
          }
        }
        if (bucket.length > 0) {
          expected.push(bucket);
        }
        const result = groupSimilaritiesByMargin(similarities, margin);
        expect(expected).toStrictEqual(result);
      })
    );
  });

  test('groups adjacent similarities within margin', () => {
    const similarities = [
      { value: 'apple', score: 0.95 },
      { value: 'apples', score: 0.92 },
      { value: 'pear', score: 0.8 },
      { value: 'pears', score: 0.78 },
    ];
    expect(groupSimilaritiesByMargin(similarities, 0.05)).toStrictEqual([
      [
        { value: 'apple', score: 0.95 },
        { value: 'apples', score: 0.92 },
      ],
      [
        { value: 'pear', score: 0.8 },
        { value: 'pears', score: 0.78 },
      ],
    ]);
  });

  test('includes similarities exactly at margin', () => {
    const similarities = [
      { value: 'apple', score: 0.9 },
      { value: 'apples', score: 0.8 },
    ];
    expect(groupSimilaritiesByMargin(similarities, 0.1)).toStrictEqual([
      similarities,
    ]);
  });

  test('groups based on adjacent scores', () => {
    const similarities = [
      { value: 'a', score: 1.0 },
      { value: 'b', score: 0.95 },
      { value: 'c', score: 0.9 },
    ];
    expect(groupSimilaritiesByMargin(similarities, 0.05)).toStrictEqual([
      similarities,
    ]);
  });
});

describe('rankSimilarities', () => {
  test('groups within margin and sorts lexicographically', () => {
    const similarities = [
      { value: 'b', score: 0.95 },
      { value: 'a', score: 0.96 },
      { value: 'c', score: 0.94 },
    ];
    const margin = 0.02;
    const topN = 10;
    const result = rankSimilarities(similarities, margin, topN);
    expect(result).toEqual(['a', 'b', 'c']);
  });

  test('splits items into separate groups when outside margin', () => {
    const similarities = [
      { value: 'b', score: 0.9 },
      { value: 'a', score: 0.8 },
      { value: 'c', score: 0.7 },
    ];
    const margin = 0.05;
    const topN = 10;
    const result = rankSimilarities(similarities, margin, topN);
    expect(result).toEqual(['b', 'a', 'c']);
  });

  test('truncates results to topN after flattening groups', () => {
    const similarities = [
      { value: 'a', score: 0.95 },
      { value: 'b', score: 0.94 },
      { value: 'c', score: 0.93 },
      { value: 'd', score: 0.92 },
    ];
    const margin = 0.05;
    const topN = 2;
    const result = rankSimilarities(similarities, margin, topN);
    expect(result).toEqual(['a', 'b']);
  });

  test('handles empty input gracefully', () => {
    const result = rankSimilarities([], 0.1, 5);
    expect(result).toEqual([]);
  });

  test('works when all scores are equal', () => {
    const similarities = [
      { value: 'b', score: 0.5 },
      { value: 'a', score: 0.5 },
      { value: 'c', score: 0.5 },
    ];
    const margin = 0.1;
    const topN = 10;
    const result = rankSimilarities(similarities, margin, topN);
    expect(result).toEqual(['a', 'b', 'c']);
  });

  test('returns fewer than topN if fewer items are available', () => {
    const similarities = [
      { value: 'a', score: 0.9 },
      { value: 'b', score: 0.85 },
    ];
    const margin = 0.1;
    const topN = 5;
    const result = rankSimilarities(similarities, margin, topN);
    expect(result).toEqual(['a', 'b']);
  });

  test('returns empty array when topN is 0', () => {
    const similarities = [
      { value: 'a', score: 0.9 },
      { value: 'b', score: 0.8 },
    ];
    const result = rankSimilarities(similarities, 0.1, 0);
    expect(result).toStrictEqual([]);
  });
});

describe('embeddingCosineSimilarities', () => {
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
    const result = await embeddingCosineSimilarities(
      mappingRequest,
      mockClient,
      2,
      0,
      0,
      0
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
    const result = await embeddingCosineSimilarities(
      mappingRequest,
      mockClient,
      20
    );
    expect(result).toStrictEqual({});
  });

  test('handles empty target terms', async () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['apple'],
      targetTerms: [],
    };
    const result = await embeddingCosineSimilarities(
      mappingRequest,
      mockClient,
      99
    );
    expect(result).toEqual({ apple: [] });
  });

  test('propagates embedTerms errors', async () => {
    mockClient.embeddings.create.mockImplementation(() => {
      throw new Error('embedding failed');
    });
    await expect(
      embeddingCosineSimilarities(baseMappingRequest, mockClient, 0)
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
      embeddingCosineSimilarities(mappingRequest, mockClient, 1, 0.1, 0.1, 0)
    ).rejects.toThrow('banana failed');
  });

  test('handles topN = 0', async () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['apple'],
      targetTerms: ['apple', 'banana'],
    };
    const result = await embeddingCosineSimilarities(
      mappingRequest,
      mockClient,
      0
    );
    expect(result).toStrictEqual({ apple: [] });
  });

  test('rankSimilarities groups values within margin', async () => {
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
    const result = await embeddingCosineSimilarities(
      mappingRequest,
      mockClient,
      3,
      0.02
    );
    expect(result).toStrictEqual({
      apple: ['apple', 'applf', 'applg'],
    });
    expect(mockClient.embeddings.create).toHaveBeenCalled();
    expect(similarity).toHaveBeenCalled();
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
    const result = await embeddingCosineSimilarities(
      mappingRequest,
      mockClient,
      3,
      0.01,
      0.8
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
    const result = await embeddingCosineSimilarities(
      mappingRequest,
      mockClient,
      3,
      0.01,
      0.8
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
    const result = await embeddingCosineSimilarities(
      mappingRequest,
      mockClient,
      3,
      0.01,
      0.8,
      0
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
    const lowContext = await embeddingCosineSimilarities(
      mappingRequest,
      mockClient,
      1,
      0,
      0,
      0.1
    );
    expect(lowContext['previous infection']).toEqual(['Prior infection']);
    const highContext = await embeddingCosineSimilarities(
      mappingRequest,
      mockClient,
      1,
      0,
      0,
      0.9
    );
    expect(highContext['previous infection']).not.toEqual(['Prior infection']);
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
    const result = await embeddingCosineSimilarities(
      mappingRequest,
      mockClient,
      2,
      0,
      0,
      0.5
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
    const result = await embeddingCosineSimilarities(
      mappingRequest,
      mockClient,
      2,
      0,
      0,
      0.3
    );
    expect(result.apple[0]).toBe('apple');
    expect(result.banana[0]).toBe('banana');
  });
});
