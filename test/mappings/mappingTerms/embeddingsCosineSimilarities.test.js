import { jest } from '@jest/globals';
import { simpleMappingTerms } from '../../fixtures/sharedFixtures';

jest.unstable_mockModule('compute-cosine-similarity', () => ({
  default: jest.fn(),
}));

jest.unstable_mockModule('../../../src/lib/openaiClient', () => ({
  default: jest.fn(),
}));

const {
  computeSimilarities,
  embedTerms,
  bucketizeSimilarities,
  default: embeddingCosineSimilarities,
} = await import(
  '../../../src/mappings/mappingTerms/embeddingsCosineSimilarities'
);

const { default: similarity } = await import('compute-cosine-similarity');

jest.unstable_unmockModule('compute-cosine-similarity');
const { default: originalSimilarity } = await import(
  'compute-cosine-similarity'
);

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

  test('returns embeddings for a single batch', async () => {
    const terms = ['apple', 'banana'];
    const fakeEmbeddings = [
      [0.1, 0.2, 0.3],
      [0.4, 0.5, 0.6],
    ];
    mockClient.embeddings.create.mockResolvedValue({
      data: fakeEmbeddings.map((embedding) => ({ embedding })),
    });
    const result = await embedTerms(terms, mockClient, 10);
    expect(mockClient.embeddings.create).toHaveBeenCalledTimes(1);
    expect(mockClient.embeddings.create).toHaveBeenCalledWith({
      model: 'text-embedding-3-small',
      input: terms,
    });
    expect(result).toEqual(fakeEmbeddings);
  });

  test('splits terms into batches correctly', async () => {
    const terms = ['a', 'b', 'c', 'd'];
    const batchSize = 2;
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((_, i) => ({ embedding: [i] })),
    }));
    const result = await embedTerms(terms, mockClient, batchSize);
    expect(mockClient.embeddings.create).toHaveBeenCalledTimes(2);
    expect(result).toEqual([[0], [1], [0], [1]]);
  });

  test('handles empty input', async () => {
    const result = await embedTerms([], mockClient);
    expect(result).toEqual([]);
    expect(mockClient.embeddings.create).not.toHaveBeenCalled();
  });

  test('maps empty and whitespace-only terms to zero vectors', async () => {
    const terms = ['apple', '', '  ', 'banana'];
    const fakeEmbeddings = [
      // Apple
      [0.1, 0.2, 0.3],
      // Banana
      [0.4, 0.5, 0.6],
    ];
    mockClient.embeddings.create.mockResolvedValueOnce({
      data: fakeEmbeddings.map((embedding) => ({ embedding })),
    });
    const result = await embedTerms(terms, mockClient, 10);
    expect(result).toHaveLength(4);
    expect(result[0]).toEqual(fakeEmbeddings[0]);
    expect(result[3]).toEqual(fakeEmbeddings[1]);
    expect(result[1].every((v) => v === 0)).toBe(true);
    expect(result[2].every((v) => v === 0)).toBe(true);
    expect(mockClient.embeddings.create).toHaveBeenCalledWith({
      model: 'text-embedding-3-small',
      input: ['apple', 'banana'],
    });
  });

  test('returns all zero-vectors when all terms are empty', async () => {
    const terms = ['', ' ', '\t'];
    const result = await embedTerms(terms, mockClient, 5);
    expect(mockClient.embeddings.create).not.toHaveBeenCalled();
    expect(result).toHaveLength(3);
    expect(result.every((v) => v.every((n) => n === 0))).toBe(true);
  });

  test('logs a warning when empty terms are skipped', async () => {
    const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const terms = ['apple', ' ', 'banana'];
    mockClient.embeddings.create.mockResolvedValueOnce({
      data: [{ embedding: [1, 1, 1] }, { embedding: [2, 2, 2] }],
    });
    await embedTerms(terms, mockClient, 10);
    expect(spy).toHaveBeenCalledWith(expect.stringContaining('Skipped'));
    spy.mockRestore();
  });

  test('logs batch progress correctly', async () => {
    const spy = jest.spyOn(console, 'log').mockImplementation(() => {});
    const terms = Array(5).fill('apple');
    mockClient.embeddings.create.mockResolvedValue({
      data: terms.slice(0, 2).map(() => ({ embedding: [1, 2, 3] })),
    });
    await embedTerms(terms, mockClient, 2);
    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining('Embedding batch 1 of 3')
    );
    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining('Embedding batch 2 of 3')
    );
    spy.mockRestore();
  });

  test('infers embedding length from first real embedding', async () => {
    const terms = ['apple', '', 'banana'];
    mockClient.embeddings.create.mockResolvedValueOnce({
      data: [
        { embedding: [0.1, 0.2, 0.3, 0.4] },
        { embedding: [0.5, 0.6, 0.7, 0.8] },
      ],
    });
    const result = await embedTerms(terms, mockClient, 10);
    expect(result[1]).toHaveLength(4);
    expect(result[1].every((v) => v === 0)).toBe(true);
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

describe('bucketizeSimilarities', () => {
  test('buckets within margin and sorts lexicographically', () => {
    const similarities = [
      { value: 'b', score: 0.95 },
      { value: 'a', score: 0.96 },
      { value: 'c', score: 0.94 },
    ];
    const bucketMargin = 0.02;
    const topN = 10;
    const result = bucketizeSimilarities(similarities, bucketMargin, topN);
    expect(result).toEqual(['a', 'b', 'c']);
  });

  test('splits items into separate buckets when outside margin', () => {
    const similarities = [
      { value: 'b', score: 0.9 },
      { value: 'a', score: 0.8 },
      { value: 'c', score: 0.7 },
    ];
    const bucketMargin = 0.05;
    const topN = 10;
    const result = bucketizeSimilarities(similarities, bucketMargin, topN);
    expect(result).toEqual(['b', 'a', 'c']);
  });

  test('truncates results to topN after flattening buckets', () => {
    const similarities = [
      { value: 'a', score: 0.95 },
      { value: 'b', score: 0.94 },
      { value: 'c', score: 0.93 },
      { value: 'd', score: 0.92 },
    ];
    const bucketMargin = 0.05;
    const topN = 2;
    const result = bucketizeSimilarities(similarities, bucketMargin, topN);
    expect(result).toEqual(['a', 'b']);
  });

  test('handles empty input gracefully', () => {
    const result = bucketizeSimilarities([], 0.1, 5);
    expect(result).toEqual([]);
  });

  test('works when all scores are equal', () => {
    const similarities = [
      { value: 'b', score: 0.5 },
      { value: 'a', score: 0.5 },
      { value: 'c', score: 0.5 },
    ];
    const bucketMargin = 0.1;
    const topN = 10;
    const result = bucketizeSimilarities(similarities, bucketMargin, topN);
    expect(result).toEqual(['a', 'b', 'c']);
  });

  test('returns fewer than topN if fewer items are available', () => {
    const similarities = [
      { value: 'a', score: 0.9 },
      { value: 'b', score: 0.85 },
    ];
    const bucketMargin = 0.1;
    const topN = 5;
    const result = bucketizeSimilarities(similarities, bucketMargin, topN);
    expect(result).toEqual(['a', 'b']);
  });

  // NEW TESTS START
  // this test tests for single linkage
  // since current code is single linkage this should pass
  test('linkage is single and not complete', () => {
    const similarities = [
      { value: 'b', score: 0.9 },
      { value: 'a', score: 0.8 },
      { value: 'c', score: 0.7 },
      { value: 'e', score: 0.6 },
      { value: 'd', score: 0.5 },
    ];
    const bucketMargin = 0.1;
    const topN = 10;
    const result = bucketizeSimilarities(similarities, bucketMargin, topN);
    // Single linkage leads to all items in the same bucket
    // [['b','a','c','e','d']]
    // Items in the same bucket are then sorted lexigraphically
    // [['a','b','c','d','e']]
    // The whole array is then flattened
    expect(result).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  // this test tests for complete linkage
  // expect to fail
  test('linkage is complete and not single', () => {
    const similarities = [
      { value: 'b', score: 0.9 },
      { value: 'a', score: 0.8 },
      { value: 'c', score: 0.7 },
      { value: 'e', score: 0.6 },
      { value: 'd', score: 0.5 },
    ];
    const bucketMargin = 0.1;
    const topN = 10;
    const result = bucketizeSimilarities(similarities, bucketMargin, topN);
    // Complete linkage creates three buckets
    // [['b','a'],['c','e'],['d']]
    // Items within the same bucket are sorted lexicographically
    // [['a','b'],['c','e'],['d']]
    // The whole array is then flattened
    expect(result).toEqual(['a', 'b', 'c', 'e', 'd']);
  });
  // NEW TESTS END
});

describe('embeddingCosineSimilarities', () => {
  let mockClient;
  const simpleDescription = 'A simple description';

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

  test('returns correct top matches and transformed flags', async () => {
    const someMappingTerms = { ...simpleMappingTerms };
    someMappingTerms.terms.canonical = ['apple', 'grapple'];
    const slotPermissibleVals = ['apple', 'banana', 'grape'];
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({
        embedding: [...term].map((char) => char.charCodeAt(0)).slice(0, 3),
      })),
    }));
    const result = await embeddingCosineSimilarities(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient,
      2,
      0,
      0,
      0
    );
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results[0]).toEqual({
      input: 'apple',
      output: ['apple', 'banana'],
      transformed: false,
    });
    expect(results[1]).toEqual({
      input: 'grapple',
      output: ['grape', 'apple'],
      transformed: true,
    });
  });

  test('handles multiple categories with separate term sets', async () => {
    const someMappingTerms = { ...simpleMappingTerms };
    someMappingTerms.terms.canonical = ['apple', 'banana'];
    someMappingTerms.terms.synonyms = ['grape', 'melon'];
    const slotPermissibleVals = ['apple', 'banana', 'grape', 'melon'];
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({
        embedding: [term.length, term.length, term.length],
      })),
    }));
    const result = await embeddingCosineSimilarities(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient,
      2
    );
    expect(result).toHaveLength(Object.keys(someMappingTerms.terms).length);
    const { results: canonicalResults } = result.find(
      (r) => r.category === 'canonical'
    );
    const { results: synonymsResults } = result.find(
      (r) => r.category === 'synonyms'
    );
    expect(canonicalResults).toHaveLength(2);
    expect(synonymsResults).toHaveLength(2);
  });

  test('handles empty terms', async () => {
    const someMappingTerms = { ...simpleMappingTerms };
    someMappingTerms.terms.canonical = [];
    const slotPermissibleVals = ['apple', 'banana'];
    const result = await embeddingCosineSimilarities(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient,
      20
    );
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results).toEqual([]);
  });

  test('handles empty permissible values', async () => {
    const someMappingTerms = { ...simpleMappingTerms };
    someMappingTerms.terms.canonical = ['apple'];
    const slotPermissibleVals = [];
    const result = await embeddingCosineSimilarities(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient,
      99
    );
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results[0].output).toEqual(['apple']);
  });

  test('propagates embedTerms errors', async () => {
    mockClient.embeddings.create.mockImplementation(() => {
      throw new Error('embedding failed');
    });
    await expect(
      embeddingCosineSimilarities(
        simpleMappingTerms,
        ['apple'],
        simpleDescription,
        mockClient,
        0
      )
    ).rejects.toThrow('embedding failed');
  });

  test('handles computeSimilarities throwing for a single term', async () => {
    const someMappingTerms = { ...simpleMappingTerms };
    someMappingTerms.terms.canonical = ['apple', 'banana'];
    const slotPermissibleVals = ['apple', 'banana'];
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({
        embedding: [term.length, term.length + 1, term.length + 2],
      })),
    }));
    similarity.mockImplementation((a, b) => {
      if (a[0] === 'banana'.length) {
        throw new Error('fail');
      }
      return originalSimilarity(a, b);
    });
    const result = await embeddingCosineSimilarities(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient,
      1,
      0,
      0,
      0
    );
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results[0].error).toBeUndefined();
    expect(results[1].error).toBe('fail');
  });

  test('handles topN = 0', async () => {
    const someMappingTerms = { ...simpleMappingTerms };
    someMappingTerms.terms.canonical = ['apple'];
    const slotPermissibleVals = ['apple', 'banana'];
    const result = await embeddingCosineSimilarities(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient,
      0
    );
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results).toHaveLength(1);
    expect(results[0].output).toEqual(['apple']);
  });

  test('bucketizeSimilarities groups values within margin', async () => {
    const someMappingTerms = {
      terms: {
        canonical: ['apple'],
      },
    };
    const slotPermissibleVals = ['apple', 'applf', 'applg', 'banana'];
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({
        embedding: [...term].map((c) => c.charCodeAt(0)),
      })),
    }));
    similarity.mockImplementation((a, b) => {
      const bStr = String.fromCharCode(...b);
      if (bStr.startsWith('appl')) {
        // All within small range -> same bucket
        return 0.95 + Math.random() * 0.002;
      }
      if (bStr === 'banana') return 0.7;
      return 0.5;
    });
    const result = await embeddingCosineSimilarities(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient,
      3,
      0.02
    );
    const { results } = result.find((r) => r.category === 'canonical');
    const { output } = results[0];
    expect(output).toEqual(['apple', 'applf', 'applg'].sort());
    expect(mockClient.embeddings.create).toHaveBeenCalled();
    expect(similarity).toHaveBeenCalled();
  });

  test('filters out values below the min similarity', async () => {
    const someMappingTerms = { terms: { canonical: ['apple'] } };
    const slotPermissibleVals = ['apple', 'banana', 'grape'];
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({ embedding: term === 'apple' ? [0] : [1] })),
    }));
    similarity.mockImplementation((a, b) => (b[0] === 0 ? 0.9 : 0.5));
    const result = await embeddingCosineSimilarities(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient,
      3,
      0.01,
      0.8
    );
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results[0].output).toEqual(['apple']);
  });

  test('returns original term if all values below min similarity', async () => {
    const someMappingTerms = { terms: { canonical: ['pear'] } };
    const slotPermissibleVals = ['apple', 'banana'];
    similarity.mockReturnValue(0.5);
    const result = await embeddingCosineSimilarities(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient,
      3,
      0.01,
      0.8
    );
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results[0].output).toEqual(['pear']);
  });

  test('respects min similarity for multiple terms', async () => {
    const someMappingTerms = { terms: { canonical: ['apple', 'grape'] } };
    const slotPermissibleVals = ['apple', 'banana', 'grape'];
    const termEmbeddingsObj = {
      apple: [0],
      banana: [1],
      grape: [2],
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
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient,
      3,
      0.01,
      0.8,
      0
    );
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results[0].output).toEqual(['apple', 'grape']);
    expect(results[1].output).toEqual(['grape', 'apple']);
  });

  test('contextWeight affects term ranking', async () => {
    const someMappingTerms = { terms: { canonical: ['previous infection'] } };
    const slotPermissibleVals = ['Prior infection', 'No prior infection'];
    const embeddingMap = {
      // Closer to 'prior infection'
      'previous infection': [1, 0.5],
      'prior infection': [1, 0],
      'no prior infection': [0, 1],
      // Slot description not normalized
      // Should move 'previous infection' closer to 'no prior infection'
      'Slot description': [0.1, 0.9],
    };
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({ embedding: embeddingMap[term] })),
    }));
    const lowContext = await embeddingCosineSimilarities(
      someMappingTerms,
      slotPermissibleVals,
      'Slot description',
      mockClient,
      1,
      0,
      0,
      0.1
    );
    const lowOutput = lowContext[0].results[0].output[0];
    expect(lowOutput).toBe('Prior infection');
    const highContext = await embeddingCosineSimilarities(
      someMappingTerms,
      slotPermissibleVals,
      'Slot description',
      mockClient,
      1,
      0,
      0,
      0.9
    );
    const highOutput = highContext[0].results[0].output[0];
    expect(highOutput).not.toBe('Prior infection');
  });

  test('contextWeight does not break empty term handling', async () => {
    const someMappingTerms = { terms: { canonical: [''] } };
    const slotPermissibleVals = ['apple', 'banana'];
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map(() => ({ embedding: [0] })),
    }));
    const result = await embeddingCosineSimilarities(
      someMappingTerms,
      slotPermissibleVals,
      'Slot description',
      mockClient,
      2,
      0,
      0,
      0.5
    );
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results[0].output).toEqual(['']);
  });

  test('Different terms == different outputs with contextWeight', async () => {
    const someMappingTerms = { terms: { canonical: ['apple', 'banana'] } };
    const slotPermissibleVals = ['apple', 'banana', 'grape'];
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => {
        if (term === 'apple') {
          return [1, 0];
        }
        if (term === 'banana') {
          return [0, 1];
        }
        return [0, 0];
      }),
    }));
    const result = await embeddingCosineSimilarities(
      someMappingTerms,
      slotPermissibleVals,
      'Slot description',
      mockClient,
      2,
      0,
      0,
      0.3
    );
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results[0].output[0]).toBe('apple');
    expect(results[1].output[0]).toBe('banana');
  });
});
