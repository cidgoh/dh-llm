import { jest } from '@jest/globals';
import { simpleMappingTerms } from '../../fixtures/sharedFixtures';

jest.unstable_mockModule('compute-cosine-similarity', () => ({
  default: jest.fn(),
}));

const {
  batchRerankCandidatesWithLLM,
  retrieveCandidatesWithEmbeddings,
  zeroShotBatchRerankOutputSchema,
  zeroShotBatchRerankPrompt,
  default: hybridEmbeddingLlmMap,
} = await import('../../../src/mappings/mappingTerms/hybridEmbeddingLlmMap');

const { default: similarity } = await import('compute-cosine-similarity');

jest.unstable_unmockModule('compute-cosine-similarity');
const { default: originalSimilarity } = await import(
  'compute-cosine-similarity'
);

// Similar to embeddingCosineSimilarities tests due to similar fn code
describe('retrieveCandidatesWithEmbeddings', () => {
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

  test('returns correct top matches', async () => {
    const someMappingTerms = {
      terms: { canonical: ['apple', 'grapple'] },
    };
    const slotPermissibleVals = ['apple', 'banana', 'grape'];
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({
        embedding: [...term].map((char) => char.charCodeAt(0)).slice(0, 3),
      })),
    }));
    const result = await retrieveCandidatesWithEmbeddings(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient,
      2,
      0,
      0
    );
    expect(Object.keys(result)).toHaveLength(2);
    expect(Object.keys(result)).toEqual(
      expect.arrayContaining(['apple', 'grapple'])
    );
    expect(result.apple).toEqual(['apple', 'banana']);
    expect(result.grapple).toEqual(['grape', 'apple']);
  });

  test('handles multiple categories with separate term sets', async () => {
    const someMappingTerms = {
      terms: { canonical: ['apple', 'banana'], synonyms: ['grape', 'melon'] },
    };
    const slotPermissibleVals = ['apple', 'banana', 'grape', 'melon'];
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({
        embedding: [term.length, term.length, term.length],
      })),
    }));
    const result = await retrieveCandidatesWithEmbeddings(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient
    );
    expect(Object.keys(result)).toHaveLength(4);
    expect(Object.keys(result)).toEqual(
      expect.arrayContaining(['apple', 'banana', 'grape', 'melon'])
    );
  });

  test('handles empty terms', async () => {
    const someMappingTerms = { terms: { canonical: [] } };
    const slotPermissibleVals = ['apple', 'banana'];
    const result = await retrieveCandidatesWithEmbeddings(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient
    );
    expect(Object.keys(result)).toHaveLength(0);
  });

  test('handles empty permissible values', async () => {
    const someMappingTerms = { terms: { canonical: ['apple'] } };
    const slotPermissibleVals = [];
    const result = await retrieveCandidatesWithEmbeddings(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient
    );
    expect(Object.keys(result)).toContain('apple');
    expect(result.apple).toHaveLength(0);
  });

  test('propagates embedTerms errors', async () => {
    mockClient.embeddings.create.mockImplementation(() => {
      throw new Error('embedding failed');
    });
    await expect(
      retrieveCandidatesWithEmbeddings(
        simpleMappingTerms,
        ['apple'],
        simpleDescription,
        mockClient
      )
    ).rejects.toThrow('embedding failed');
  });

  test('propagates computeSimilarities errors', async () => {
    const someMappingTerms = { terms: { canonical: ['apple', 'banana'] } };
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
    await expect(
      retrieveCandidatesWithEmbeddings(
        someMappingTerms,
        slotPermissibleVals,
        simpleDescription,
        mockClient,
        99,
        0,
        0
      )
    ).rejects.toThrow('fail');
  });

  test('handles topK = 0', async () => {
    const someMappingTerms = { terms: { canonical: ['apple'] } };
    const slotPermissibleVals = ['apple', 'banana'];
    const result = await retrieveCandidatesWithEmbeddings(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient,
      0
    );
    expect(Object.keys(result)).toHaveLength(1);
    expect(result.apple).toHaveLength(0);
  });

  test('filters out values below the min similarity', async () => {
    const someMappingTerms = { terms: { canonical: ['apple'] } };
    const slotPermissibleVals = ['apple', 'banana', 'grape'];
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({ embedding: term === 'apple' ? [0] : [1] })),
    }));
    similarity.mockImplementation((a, b) => (b[0] === 0 ? 0.9 : 0.5));
    const result = await retrieveCandidatesWithEmbeddings(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient,
      3,
      0.8,
      0
    );
    expect(Object.keys(result)).toContain('apple');
    expect(result.apple).toEqual(['apple']);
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
    const result = await retrieveCandidatesWithEmbeddings(
      someMappingTerms,
      slotPermissibleVals,
      simpleDescription,
      mockClient,
      3,
      0.8,
      0
    );
    expect(Object.keys(result)).toHaveLength(2);
    expect(result.apple).toEqual(['apple', 'grape']);
    expect(result.grape).toEqual(['grape', 'apple']);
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
    const lowContext = await retrieveCandidatesWithEmbeddings(
      someMappingTerms,
      slotPermissibleVals,
      'Slot description',
      mockClient,
      1,
      0,
      0.1
    );
    expect(Object.keys(lowContext)).toContain('previous infection');
    expect(lowContext['previous infection'][0]).toBe('Prior infection');
    const highContext = await retrieveCandidatesWithEmbeddings(
      someMappingTerms,
      slotPermissibleVals,
      'Slot description',
      mockClient,
      1,
      0,
      0.9
    );
    expect(Object.keys(highContext)).toContain('previous infection');
    expect(highContext['previous infection'][0]).not.toBe('Prior infection');
  });

  test('contextWeight does not break empty term handling', async () => {
    const someMappingTerms = { terms: { canonical: [''] } };
    const slotPermissibleVals = ['apple', 'banana'];
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map(() => ({ embedding: Array(1536).fill(0) })),
    }));
    const result = await retrieveCandidatesWithEmbeddings(
      someMappingTerms,
      slotPermissibleVals,
      'Slot description',
      mockClient,
      2,
      0,
      0.5
    );
    expect(Object.keys(result)).toEqual(['']);
  });
});

// Similar to zeroShotPrompt tests due to similar fn code
describe('zeroShotBatchRerankPrompt', () => {
  test('returns string with candidates obj and slot desc', () => {
    const candidates = {
      'blood sugar check': [
        'Glucose monitoring',
        'HbA1c test',
        'Fasting blood glucose',
        'Insulin test',
        'Lipid profile',
      ],
      'cholesterol test': [
        'Lipid profile',
        'LDL cholesterol test',
        'HDL cholesterol test',
        'Triglyceride test',
        'Glucose monitoring',
      ],
    };
    const slotDescription =
      'Medical tests used to evaluate a patient’s health status.';
    const prompt = zeroShotBatchRerankPrompt(candidates, slotDescription);
    expect(prompt).toContain(slotDescription);
    expect(typeof prompt).toBe('string');
    Object.keys(candidates).forEach((term) => {
      expect(prompt).toContain(term);
    });
    Object.values(candidates)
      .flat()
      .forEach((term) => {
        expect(prompt).toContain(term);
      });
    expect(prompt).toContain('up to 5 terms');
    expect(prompt).toMatchSnapshot();
  });

  test('topN parameter is reflected correctly', () => {
    const candidates = { x: ['y'] };
    const slotDescription = 'z';
    const prompt = zeroShotBatchRerankPrompt(candidates, slotDescription, 10);
    expect(prompt).toContain('up to 10 terms');
    expect(prompt).toMatchSnapshot();
  });

  test('empty candidates and slot desc still generate a valid string', () => {
    const prompt1 = zeroShotBatchRerankPrompt({}, [], 2);
    const prompt2 = zeroShotBatchRerankPrompt({ x: [] }, [], 2);
    expect(typeof prompt1).toBe('string');
    expect(typeof prompt2).toBe('string');
    [prompt1, prompt2].forEach((prompt) => {
      expect(prompt).toContain(
        'The input strings represent the following type of data:'
      );
      expect(prompt).toContain('Input object:');
      expect(prompt).toContain('up to 2 terms');
      expect(prompt).toMatchSnapshot();
    });
  });
});

// Similar to llmOutputSchema tests due to similar fn code
describe('zeroShotBatchRerankOutputSchema', () => {
  const candidates = {
    'blood sugar check': [
      'Glucose monitoring',
      'HbA1c test',
      'Fasting blood glucose',
      'Insulin test',
      'Lipid profile',
    ],
    'cholesterol test': [
      'Lipid profile',
      'LDL cholesterol test',
      'HDL cholesterol test',
      'Triglyceride test',
      'Glucose monitoring',
    ],
  };
  const topN = 5;
  const schema = zeroShotBatchRerankOutputSchema(candidates, topN);

  test('valid mapping passes', () => {
    const validData = {
      'blood sugar check': ['Glucose monitoring', 'HbA1c test'],
      'cholesterol test': ['Lipid profile'],
    };
    expect(() => schema.parse(validData)).not.toThrow();
  });

  test('array longer than topN fails', () => {
    const invalidData = {
      'blood sugar check': ['A', 'B', 'C', 'D', 'E', 'F'],
      'cholesterol test': ['Lipid profile'],
    };
    expect(() => schema.parse(invalidData)).toThrow();
  });

  test('wrong type fails', () => {
    const invalidData = {
      'blood sugar check': 'Glucose monitoring',
      'cholesterol test': ['Lipid profile'],
    };
    expect(() => schema.parse(invalidData)).toThrow();
  });

  test('missing key fails', () => {
    const invalidData = {
      'blood sugar check': ['Glucose monitoring'],
      // 'cholesterol test' missing
    };
    expect(() => schema.parse(invalidData)).toThrow();
  });

  test('extra keys disallowed', () => {
    const extraKeyData = {
      'blood sugar check': ['Glucose monitoring'],
      'cholesterol test': ['Lipid profile'],
      unexpected: ['foo'],
    };
    expect(() => schema.parse(extraKeyData)).toThrow();
  });

  test('extra values disallowed', () => {
    const extraValData = {
      'blood sugar check': ['Glucose monitoring', 'foo'],
      'cholesterol test': ['Lipid profile'],
    };
    expect(() => schema.parse(extraValData)).toThrow();
  });
});

describe('batchRerankCandidatesWithLLM', () => {
  test('stub functionality', async () => {
    const result = await batchRerankCandidatesWithLLM({}, [], '', {});
    expect(result).toEqual({});
  });
});

describe('hybridEmbeddingLlmMap', () => {
  test('stub functionality', async () => {
    const result = await hybridEmbeddingLlmMap({}, [], '', {});
    expect(result).toEqual([]);
  });
});
