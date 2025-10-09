import { jest } from '@jest/globals';
import embeddingCosineSimilarities, {
  embedTerms,
} from '../../../src/mappings/mappingTerms/embeddingsCosineSimilarities';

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

describe('embeddingCosineSimilarities', () => {
  test('the stub fn', () => {
    expect(() => embeddingCosineSimilarities({}, [])).toThrow();
  });
});
