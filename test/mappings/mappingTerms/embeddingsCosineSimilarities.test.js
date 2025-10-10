import { beforeEach, jest } from '@jest/globals';

jest.unstable_mockModule('compute-cosine-similarity', () => ({
  default: jest.fn(),
}));
const { default: similarity } = await import('compute-cosine-similarity');
const {
  computeSimilarities,
  embedTerms,
  getTopMatches,
  default: embeddingCosineSimilarities,
} = await import(
  '../../../src/mappings/mappingTerms/embeddingsCosineSimilarities'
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

describe('getTopMatches', () => {
  test('returns top N values sorted by descending score', () => {
    const similarities = [
      { value: 'a', score: 0.2 },
      { value: 'b', score: 0.9 },
      { value: 'c', score: 0.5 },
    ];
    const result = getTopMatches(similarities, 2);
    expect(result).toEqual(['b', 'c']);
  });

  test('works when input is already sorted', () => {
    const similarities = [
      { value: 'b', score: 0.9 },
      { value: 'c', score: 0.5 },
      { value: 'a', score: 0.2 },
    ];
    const result = getTopMatches(similarities, 2);
    expect(result).toEqual(['b', 'c']);
  });

  test('returns all values if topN exceeds array length', () => {
    const similarities = [
      { value: 'x', score: 0.1 },
      { value: 'y', score: 0.2 },
    ];
    const result = getTopMatches(similarities, 5);
    expect(result).toEqual(['y', 'x']);
  });

  test('returns empty array if input is empty', () => {
    const result = getTopMatches([], 3);
    expect(result).toEqual([]);
  });

  test('returns empty array if topN is 0', () => {
    const similarities = [
      { value: 'a', score: 0.5 },
      { value: 'b', score: 0.9 },
    ];
    const result = getTopMatches(similarities, 0);
    expect(result).toEqual([]);
  });
});

describe('embeddingCosineSimilarities', () => {
  test('the stub fn', () => {
    expect(() => embeddingCosineSimilarities({}, [])).toThrow();
  });
});
