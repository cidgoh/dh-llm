import { ZodError } from 'zod';
import { jest } from '@jest/globals';
import { simpleMappingTerms } from '../../fixtures/sharedFixtures.js';

jest.unstable_mockModule('compute-cosine-similarity', () => ({
  default: jest.fn(),
}));

const {
  averageZeroShotConfidenceOutputs,
  bucketSortCandidateConfidences,
  generateScoredTermCandidatePairCollectionByBatch,
  parseZeroShotCandidateConfidenceOutput,
  retrieveCandidatesWithEmbeddings,
  zeroShotCandidateConfidenceResponsesAPICall,
  zeroShotCandidateConfidenceOutputSchema,
  zeroShotCandidateConfidencePrompt,
  zeroShotCandidateConfidenceWithLLM,
  default: embedLlmMap,
} = await import('../../../src/mappings/mappingTerms/embedLlmMap.js');

const { default: similarity } = await import('compute-cosine-similarity');

jest.unstable_unmockModule('compute-cosine-similarity');
const { default: originalSimilarity } = await import(
  'compute-cosine-similarity'
);

describe('zeroShotCandidateConfidenceOutputSchema', () => {
  test('accepts valid LLM output', () => {
    const input = {
      results: [{ key: 'apple', candidate: 'apple', confidence: 0.9 }],
    };
    const result = zeroShotCandidateConfidenceOutputSchema.safeParse(input);
    expect(result.success).toBe(true);
  });

  test('rejects missing results array', () => {
    const input = {};
    const result = zeroShotCandidateConfidenceOutputSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  test('rejects invalid confidence values', () => {
    const input = {
      results: [{ key: 'apple', candidate: 'apple', confidence: 1.5 }],
    };
    const result = zeroShotCandidateConfidenceOutputSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  test('rejects missing required fields', () => {
    const input = {
      results: [{ key: 'apple', candidate: 'apple' }],
    };
    const result = zeroShotCandidateConfidenceOutputSchema.safeParse(input);
    expect(result.success).toBe(false);
  });
});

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

describe('zeroShotCandidateConfidencePrompt', () => {
  test('default prompt construction', () => {
    const termCandidatePairs = [
      {
        term: 'blood sugar check',
        candidate: 'Glucose monitoring',
      },
      {
        term: 'cholesterol test',
        candidate: 'Lipid profile',
      },
    ];
    const fieldDescription =
      'Medical tests used to evaluate a patient’s health status.';
    const prompt = zeroShotCandidateConfidencePrompt(
      termCandidatePairs,
      fieldDescription
    );
    expect(prompt).toContain(fieldDescription);
    termCandidatePairs.forEach(({ term, candidate }) => {
      expect(prompt).toContain(term);
      expect(prompt).toContain(candidate);
    });
    expect(prompt).toContain('"term"');
    expect(prompt).toContain('"candidate"');
    expect(prompt).toContain('"score"');
    expect(prompt).toMatchSnapshot();
  });

  test('empty values', () => {
    let prompt;
    expect(() => {
      prompt = zeroShotCandidateConfidencePrompt([], '');
    }).not.toThrow();
    expect(typeof prompt).toBe('string');
    expect(prompt).toContain('Input:');
    expect(prompt).toContain('[]');
    expect(prompt).toMatchSnapshot();
  });
});

describe('zeroShotCandidateConfidenceResponsesAPICall', () => {
  const mockClient = {
    responses: {
      create: jest.fn(),
    },
  };
  const prompt = 'some prompt';
  const termCandidatePairs = [
    { term: 'apple', candidate: 'apple' },
    { term: 'apple', candidate: 'grape' },
    { term: 'grapple', candidate: 'grape' },
    { term: 'grapple', candidate: 'apple' },
  ];

  afterEach(() => {
    jest.clearAllMocks();
  });

  test('returns output_text as-is from the LLM client', async () => {
    const outputText = JSON.stringify({
      results: [
        { term: 'apple', candidate: 'apple', score: 1.0 },
        { term: 'apple', candidate: 'grape', score: 0.35 },
        { term: 'grapple', candidate: 'grape', score: 0.85 },
        { term: 'grapple', candidate: 'apple', score: 0.8 },
      ],
    });
    mockClient.responses.create.mockResolvedValue({
      output_text: outputText,
    });
    const result = await zeroShotCandidateConfidenceResponsesAPICall(
      prompt,
      mockClient,
      termCandidatePairs
    );
    expect(result).toBe(outputText);
  });

  test('builds schema using number of term-candidate pairs', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: '{"results":[]}',
    });
    await zeroShotCandidateConfidenceResponsesAPICall(
      prompt,
      mockClient,
      termCandidatePairs
    );
    const callArgs = mockClient.responses.create.mock.calls[0][0];
    const { schema } = callArgs.text.format;
    expect(schema.required).toStrictEqual(['results']);
    expect(schema.properties.results.minItems).toBe(termCandidatePairs.length);
    expect(schema.properties.results.maxItems).toBe(termCandidatePairs.length);
  });

  test('throws if LLM client errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      zeroShotCandidateConfidenceResponsesAPICall(
        prompt,
        mockClient,
        termCandidatePairs
      )
    ).rejects.toThrow('LLM down');
  });
});

describe('parseZeroShotCandidateConfidenceOutput', () => {
  test('returns parsed and validated scored term-candidate pairs', () => {
    const outputText = JSON.stringify({
      results: [
        { term: 'apple', candidate: 'apple', score: 1 },
        { term: 'apple', candidate: 'grape', score: 0.35 },
        { term: 'grapple', candidate: 'grape', score: 0.85 },
      ],
    });
    expect(parseZeroShotCandidateConfidenceOutput(outputText)).toStrictEqual([
      { term: 'apple', candidate: 'apple', score: 1 },
      { term: 'apple', candidate: 'grape', score: 0.35 },
      { term: 'grapple', candidate: 'grape', score: 0.85 },
    ]);
  });

  test('returns an empty list for empty results', () => {
    const outputText = JSON.stringify({
      results: [],
    });
    expect(parseZeroShotCandidateConfidenceOutput(outputText)).toStrictEqual(
      []
    );
  });

  test('throws if output is not valid JSON', () => {
    expect(() => parseZeroShotCandidateConfidenceOutput('not-json')).toThrow(
      SyntaxError
    );
  });

  test('throws if results do not satisfy the expected shape', () => {
    const outputText = JSON.stringify({
      results: [
        {
          term: 'apple',
          candidate: 'apple',
          // missing score
        },
      ],
    });
    expect(() => parseZeroShotCandidateConfidenceOutput(outputText)).toThrow(
      ZodError
    );
  });

  test.each([-0.1, 1.1])(
    'throws if score is outside the allowed range: %s',
    (score) => {
      const outputText = JSON.stringify({
        results: [
          {
            term: 'apple',
            candidate: 'apple',
            score,
          },
        ],
      });
      expect(() => parseZeroShotCandidateConfidenceOutput(outputText)).toThrow(
        ZodError
      );
    }
  );
});

describe('generateScoredTermCandidatePairCollectionByBatch', () => {
  const mockClient = {
    responses: {
      create: jest.fn(),
    },
  };
  const fieldDescription =
    'Medical tests used to evaluate a patient’s health status.';

  afterEach(() => {
    jest.clearAllMocks();
  });

  // eslint-disable-next-line
  const mockLLMResponses = (responses) => {
    responses.forEach((response) => {
      mockClient.responses.create.mockResolvedValueOnce({
        output_text: JSON.stringify({ results: response }),
      });
    });
  };

  test('generates repeated samples for each batch', async () => {
    const batches = [
      [
        {
          term: 'blood sugar check',
          candidate: 'Glucose monitoring',
        },
        {
          term: 'cholesterol test',
          candidate: 'Lipid profile',
        },
      ],
      [
        {
          term: 'BS check',
          candidate: 'Blood test',
        },
      ],
    ];
    mockLLMResponses([
      [
        {
          term: 'blood sugar check',
          candidate: 'Glucose monitoring',
          score: 0.95,
        },
        {
          term: 'cholesterol test',
          candidate: 'Lipid profile',
          score: 0.9,
        },
      ],
      [
        {
          term: 'blood sugar check',
          candidate: 'Glucose monitoring',
          score: 0.85,
        },
        {
          term: 'cholesterol test',
          candidate: 'Lipid profile',
          score: 0.8,
        },
      ],
      [
        {
          term: 'BS check',
          candidate: 'Blood test',
          score: 0.75,
        },
      ],
      [
        {
          term: 'BS check',
          candidate: 'Blood test',
          score: 0.7,
        },
      ],
    ]);
    const result = await generateScoredTermCandidatePairCollectionByBatch(
      batches,
      fieldDescription,
      mockClient,
      2,
      15
    );
    expect(result).toStrictEqual([
      [
        {
          term: 'blood sugar check',
          candidate: 'Glucose monitoring',
          score: 0.95,
        },
        {
          term: 'cholesterol test',
          candidate: 'Lipid profile',
          score: 0.9,
        },
      ],
      [
        {
          term: 'blood sugar check',
          candidate: 'Glucose monitoring',
          score: 0.85,
        },
        {
          term: 'cholesterol test',
          candidate: 'Lipid profile',
          score: 0.8,
        },
      ],
      [
        {
          term: 'BS check',
          candidate: 'Blood test',
          score: 0.75,
        },
      ],
      [
        {
          term: 'BS check',
          candidate: 'Blood test',
          score: 0.7,
        },
      ],
    ]);
    expect(mockClient.responses.create).toHaveBeenCalledTimes(4);
  });

  test('returns empty array when there are no batches', async () => {
    const result = await generateScoredTermCandidatePairCollectionByBatch(
      [],
      fieldDescription,
      mockClient,
      2,
      15
    );
    expect(result).toStrictEqual([]);
    expect(mockClient.responses.create).not.toHaveBeenCalled();
  });

  test('throws if LLM client errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      generateScoredTermCandidatePairCollectionByBatch(
        [
          [
            {
              term: 'blood sugar check',
              candidate: 'Glucose monitoring',
            },
          ],
        ],
        fieldDescription,
        mockClient,
        1,
        15
      )
    ).rejects.toThrow('LLM down');
  });

  test('does not exceed configured concurrency', async () => {
    let activeCalls = 0;
    let maxActiveCalls = 0;
    mockClient.responses.create.mockImplementation(async () => {
      activeCalls += 1;
      maxActiveCalls = Math.max(maxActiveCalls, activeCalls);
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
      activeCalls -= 1;
      return {
        output_text: JSON.stringify({ results: [] }),
      };
    });
    await generateScoredTermCandidatePairCollectionByBatch(
      [
        [{ term: 'a', candidate: 'A' }],
        [{ term: 'b', candidate: 'B' }],
        [{ term: 'c', candidate: 'C' }],
      ],
      fieldDescription,
      mockClient,
      3,
      2
    );
    expect(mockClient.responses.create).toHaveBeenCalledTimes(9);
    expect(maxActiveCalls).toBe(2);
  });
});

describe('averageZeroShotConfidenceOutputs', () => {
  test('averages multiple confidences for same key-candidate pair', () => {
    const input = [
      { key: 'apple', candidate: 'apple', confidence: 1 },
      { key: 'apple', candidate: 'apple', confidence: 0 },
    ];
    const result = averageZeroShotConfidenceOutputs(input);
    expect(result.apple.apple).toBe(0.5);
  });

  test('keeps separate candidates independent under same key', () => {
    const input = [
      { key: 'apple', candidate: 'apple', confidence: 1 },
      { key: 'apple', candidate: 'grape', confidence: 0 },
    ];
    const result = averageZeroShotConfidenceOutputs(input);
    expect(result.apple.apple).toBe(1);
    expect(result.apple.grape).toBe(0);
  });

  test('keeps separate keys isolated', () => {
    const input = [
      { key: 'apple', candidate: 'banana', confidence: 0.2 },
      { key: 'banana', candidate: 'banana', confidence: 0.8 },
    ];
    const result = averageZeroShotConfidenceOutputs(input);
    expect(result.apple.banana).toBe(0.2);
    expect(result.banana.banana).toBe(0.8);
  });

  test('handles single entry correctly', () => {
    const input = [{ key: 'apple', candidate: 'melon', confidence: 0.7 }];
    const result = averageZeroShotConfidenceOutputs(input);
    expect(result.apple.melon).toBe(0.7);
  });

  test('handles empty input gracefully', () => {
    const result = averageZeroShotConfidenceOutputs([]);
    expect(result).toEqual({});
  });
});

describe('zeroShotCandidateConfidenceWithLLM', () => {
  const mockClient = {
    responses: {
      create: jest.fn(),
    },
  };

  const slotName = 'Medical Test Names';
  const slotDescription =
    'Medical tests used to evaluate a patient’s health status.';

  afterEach(() => {
    jest.clearAllMocks();
  });

  // eslint-disable-next-line
  const mockLLMResponses = (responses) => {
    responses.forEach((r) => {
      mockClient.responses.create.mockResolvedValueOnce({
        output_text: `{ "results": ${JSON.stringify(r, null, 2)} }`,
      });
    });
  };

  test('processes multiple keys/samples, and returns averages', async () => {
    const flattenedCandidates = [
      { key: 'blood sugar check', candidate: 'Glucose monitoring' },
      { key: 'blood sugar check', candidate: 'Blood test' },
      { key: 'cholesterol test', candidate: 'Lipid profile' },
    ];
    mockLLMResponses([
      [
        {
          key: 'blood sugar check',
          candidate: 'Glucose monitoring',
          confidence: 0.8,
        },
        { key: 'blood sugar check', candidate: 'Blood test', confidence: 0.4 },
        {
          key: 'cholesterol test',
          candidate: 'Lipid profile',
          confidence: 0.9,
        },
      ],
      [
        {
          key: 'blood sugar check',
          candidate: 'Glucose monitoring',
          confidence: 0.6,
        },
        { key: 'blood sugar check', candidate: 'Blood test', confidence: 0.6 },
        {
          key: 'cholesterol test',
          candidate: 'Lipid profile',
          confidence: 0.7,
        },
      ],
    ]);
    const result = await zeroShotCandidateConfidenceWithLLM(
      flattenedCandidates,
      slotName,
      slotDescription,
      mockClient,
      10,
      2
    );
    expect(Object.keys(result).sort()).toEqual([
      'blood sugar check',
      'cholesterol test',
    ]);
    expect(result['blood sugar check']['Glucose monitoring']).toBeCloseTo(0.7);
    expect(result['blood sugar check']['Blood test']).toBeCloseTo(0.5);
    expect(result['cholesterol test']['Lipid profile']).toBeCloseTo(0.8);
    expect(mockClient.responses.create).toHaveBeenCalledTimes(2);
  });

  test('calls LLM correct number of times (batches × samples)', async () => {
    const flattenedCandidates = Array.from({ length: 120 }, (_, i) => ({
      key: `k${i}`,
      candidate: `c${i}`,
    }));
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({ results: [] }),
    });
    await zeroShotCandidateConfidenceWithLLM(
      flattenedCandidates,
      slotName,
      slotDescription,
      mockClient,
      50,
      3
    );
    // 120 items → 3 batches × 3 samples = 9 calls
    expect(mockClient.responses.create).toHaveBeenCalledTimes(9);
  });

  test('splits batches correctly with no off-by-one bugs', async () => {
    const flattenedCandidates = Array.from({ length: 60 }, (_, i) => ({
      key: `k${i}`,
      candidate: `c${i}`,
    }));
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({ results: [] }),
    });
    await zeroShotCandidateConfidenceWithLLM(
      flattenedCandidates,
      slotName,
      slotDescription,
      mockClient,
      50,
      1
    );
    const firstCall = JSON.stringify(
      mockClient.responses.create.mock.calls[0][0]
    );
    const secondCall = JSON.stringify(
      mockClient.responses.create.mock.calls[1][0]
    );
    expect(firstCall).toContain('k0');
    expect(firstCall).toContain('k49');
    expect(secondCall).toContain('k50');
    expect(secondCall).toContain('k59');
  });

  test('handles missing candidates across samples', async () => {
    const flattenedCandidates = [
      { key: 'blood sugar check', candidate: 'Glucose monitoring' },
      { key: 'blood sugar check', candidate: 'Blood test' },
    ];
    mockLLMResponses([
      [
        {
          key: 'blood sugar check',
          candidate: 'Glucose monitoring',
          confidence: 0.8,
        },
      ],
      [{ key: 'blood sugar check', candidate: 'Blood test', confidence: 0.6 }],
    ]);
    const result = await zeroShotCandidateConfidenceWithLLM(
      flattenedCandidates,
      slotName,
      slotDescription,
      mockClient,
      2
    );
    expect(result['blood sugar check']).toBeDefined();
    expect(Object.keys(result['blood sugar check']).length).toBeGreaterThan(0);
  });

  test('returns empty object for empty input', async () => {
    const result = await zeroShotCandidateConfidenceWithLLM(
      [],
      slotName,
      slotDescription,
      mockClient
    );
    expect(result).toEqual({});
    expect(mockClient.responses.create).not.toHaveBeenCalled();
  });

  test('throws if LLM client errors', async () => {
    const flattenedCandidates = [{ key: 'k', candidate: 'c' }];
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));

    await expect(
      zeroShotCandidateConfidenceWithLLM(
        flattenedCandidates,
        slotName,
        slotDescription,
        mockClient
      )
    ).rejects.toThrow('LLM down');
  });

  test('fails when any LLM output is malformed', async () => {
    const flattenedCandidates = [
      { key: 'blood sugar check', candidate: 'Glucose monitoring' },
      { key: 'blood sugar check', candidate: 'Blood test' },
    ];
    mockLLMResponses([
      ['not-valid-json'],
      [{ key: 'blood sugar check', candidate: 'Blood test', confidence: 0.6 }],
    ]);
    await expect(
      zeroShotCandidateConfidenceWithLLM(
        flattenedCandidates,
        slotName,
        slotDescription,
        mockClient,
        2
      )
    ).rejects.toThrow();
  });

  test('does not exceed configured concurrency', async () => {
    const flattenedCandidates = Array.from({ length: 6 }, (_, i) => ({
      key: `k${i}`,
      candidate: `c${i}`,
    }));
    let activeCalls = 0;
    let maxActiveCalls = 0;
    mockClient.responses.create.mockImplementation(async () => {
      activeCalls += 1;
      maxActiveCalls = Math.max(maxActiveCalls, activeCalls);
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
      activeCalls -= 1;
      return {
        output_text: JSON.stringify({ results: [] }),
      };
    });
    await zeroShotCandidateConfidenceWithLLM(
      flattenedCandidates,
      slotName,
      slotDescription,
      mockClient,
      2,
      2,
      2
    );
    expect(mockClient.responses.create).toHaveBeenCalledTimes(6);
    expect(maxActiveCalls).toBe(2);
  });
});

// Similar to rankSimilarities tests due to similar fn code
describe('bucketSortCandidateConfidences', () => {
  test('buckets within margin and sorts lexicographically', () => {
    const confidences = {
      b: 0.95,
      a: 0.96,
      c: 0.94,
    };
    const bucketMargin = 0.02;
    const topN = 10;
    const result = bucketSortCandidateConfidences(
      confidences,
      bucketMargin,
      topN
    );
    expect(result).toEqual(['a', 'b', 'c']);
  });

  test('splits items into separate buckets when outside margin', () => {
    const confidences = {
      b: 0.9,
      a: 0.8,
      c: 0.7,
    };
    const bucketMargin = 0.05;
    const topN = 10;
    const result = bucketSortCandidateConfidences(
      confidences,
      bucketMargin,
      topN
    );
    expect(result).toEqual(['b', 'a', 'c']);
  });

  test('truncates results to topN after flattening buckets', () => {
    const confidences = {
      a: 0.95,
      b: 0.94,
      c: 0.93,
      d: 0.92,
    };
    const bucketMargin = 0.05;
    const topN = 2;
    const result = bucketSortCandidateConfidences(
      confidences,
      bucketMargin,
      topN
    );
    expect(result).toEqual(['a', 'b']);
  });

  test('handles empty input gracefully', () => {
    const result = bucketSortCandidateConfidences({}, 0.1, 5);
    expect(result).toEqual([]);
  });

  test('works when all confidences are equal', () => {
    const confidences = {
      b: 0.5,
      a: 0.5,
      c: 0.5,
    };
    const bucketMargin = 0.1;
    const topN = 10;
    const result = bucketSortCandidateConfidences(
      confidences,
      bucketMargin,
      topN
    );
    expect(result).toEqual(['a', 'b', 'c']);
  });

  test('returns fewer than topN if fewer items are available', () => {
    const confidences = {
      a: 0.9,
      b: 0.85,
    };
    const bucketMargin = 0.1;
    const topN = 10;
    const result = bucketSortCandidateConfidences(
      confidences,
      bucketMargin,
      topN
    );
    expect(result).toEqual(['a', 'b']);
  });

  test('linkage is complete and not single', () => {
    const confidences = {
      b: 0.9,
      a: 0.8,
      c: 0.7,
      e: 0.6,
      d: 0.5,
    };
    const bucketMargin = 0.1;
    const topN = 10;
    const result = bucketSortCandidateConfidences(
      confidences,
      bucketMargin,
      topN
    );
    expect(result).toEqual(['a', 'b', 'c', 'e', 'd']);
  });
});

describe('embedLlmMap', () => {
  const mappingRequest = {
    fieldName: 'Medical Test Names',
    fieldDescription:
      'Medical tests used to evaluate a patient’s health status.',
    inputTerms: ['blood sugar check', 'cholesterol test', 'BS check'],
    targetTerms: ['Glucose monitoring', 'Lipid profile', 'Blood test'],
  };

  let mockClient;

  beforeEach(() => {
    jest.clearAllMocks();
    mockClient = {
      embeddings: {
        create: jest.fn(),
      },
      responses: {
        create: jest.fn(),
      },
    };
    similarity.mockImplementation((a, b) => originalSimilarity(a, b));
  });

  // eslint-disable-next-line
  const mockEmbeddings = (similarities) => {
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map((term) => ({
        embedding: [similarities[term] ?? 0],
      })),
    }));
  };

  // eslint-disable-next-line
  const mockLLMResponses = (responses) => {
    responses.forEach((response) => {
      mockClient.responses.create.mockResolvedValueOnce({
        output_text: JSON.stringify({ results: response }),
      });
    });
  };

  test('returns candidates ranked by averaged LLM confidence', async () => {
    mockEmbeddings({
      'blood sugar check': 1,
      'cholesterol test': 2,
      'BS check': 3,
      'glucose monitoring': 4,
      'lipid profile': 5,
      'blood test': 6,
      [mappingRequest.fieldDescription]: 0,
    });
    similarity.mockReturnValue(0.9);
    mockLLMResponses([
      [
        {
          term: 'blood sugar check',
          candidate: 'Glucose monitoring',
          score: 0.9,
        },
        {
          term: 'blood sugar check',
          candidate: 'Blood test',
          score: 0.7,
        },
        {
          term: 'cholesterol test',
          candidate: 'Lipid profile',
          score: 0.95,
        },
        {
          term: 'BS check',
          candidate: 'Blood test',
          score: 0.8,
        },
      ],
      [
        {
          term: 'blood sugar check',
          candidate: 'Glucose monitoring',
          score: 0.8,
        },
        {
          term: 'blood sugar check',
          candidate: 'Blood test',
          score: 0.9,
        },
        {
          term: 'cholesterol test',
          candidate: 'Lipid profile',
          score: 0.9,
        },
        {
          term: 'BS check',
          candidate: 'Blood test',
          score: 0.85,
        },
      ],
    ]);
    const result = await embedLlmMap(mappingRequest, mockClient, {
      topN: 2,
      topK: 2,
      minSimilarity: 0,
      contextWeight: 0,
      confidenceGroupMargin: 0,
      batchSize: 50,
      samplesPerBatch: 2,
      concurrency: 15,
    });
    expect(result).toStrictEqual({
      'blood sugar check': ['Glucose monitoring', 'Blood test'],
      'cholesterol test': ['Lipid profile'],
      'BS check': ['Blood test'],
    });
    expect(mockClient.responses.create).toHaveBeenCalledTimes(2);
  });

  test('preserves input terms with no embedding candidates', async () => {
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map(() => ({ embedding: [1] })),
    }));
    similarity.mockImplementation((a, b) => {
      if (a[0] === 1 && b[0] === 1) return 0.5;
      return 0;
    });
    const result = await embedLlmMap(mappingRequest, mockClient, {
      minSimilarity: 0.8,
      contextWeight: 0,
    });
    expect(result).toStrictEqual({
      'blood sugar check': [],
      'cholesterol test': [],
      'BS check': [],
    });
    expect(mockClient.responses.create).not.toHaveBeenCalled();
  });

  test('returns empty result for empty input terms', async () => {
    const result = await embedLlmMap(
      {
        ...mappingRequest,
        inputTerms: [],
      },
      mockClient
    );
    expect(result).toStrictEqual({});
    expect(mockClient.embeddings.create).not.toHaveBeenCalled();
    expect(mockClient.responses.create).not.toHaveBeenCalled();
  });

  test('respects topN when ranking confidence scores', async () => {
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map(() => ({ embedding: [1] })),
    }));
    similarity.mockReturnValue(0.9);
    mockLLMResponses([
      [
        {
          term: 'blood sugar check',
          candidate: 'Glucose monitoring',
          score: 0.9,
        },
        {
          term: 'blood sugar check',
          candidate: 'Lipid profile',
          score: 0.8,
        },
        {
          term: 'blood sugar check',
          candidate: 'Blood test',
          score: 0.7,
        },
        {
          term: 'cholesterol test',
          candidate: 'Glucose monitoring',
          score: 0.9,
        },
        {
          term: 'cholesterol test',
          candidate: 'Lipid profile',
          score: 0.8,
        },
        {
          term: 'cholesterol test',
          candidate: 'Blood test',
          score: 0.7,
        },
        {
          term: 'BS check',
          candidate: 'Glucose monitoring',
          score: 0.9,
        },
        {
          term: 'BS check',
          candidate: 'Lipid profile',
          score: 0.8,
        },
        {
          term: 'BS check',
          candidate: 'Blood test',
          score: 0.7,
        },
      ],
    ]);

    const result = await embedLlmMap(mappingRequest, mockClient, {
      topN: 1,
      topK: 3,
      minSimilarity: 0,
      contextWeight: 0,
      confidenceGroupMargin: 0,
      batchSize: 50,
      samplesPerBatch: 1,
      concurrency: 15,
    });
    Object.values(result).forEach((candidates) => {
      expect(candidates).toHaveLength(1);
    });
  });

  test('throws if embedding client errors', async () => {
    mockClient.embeddings.create.mockRejectedValue(
      new Error('embedding failed')
    );
    await expect(embedLlmMap(mappingRequest, mockClient)).rejects.toThrow(
      'embedding failed'
    );
  });

  test('throws if LLM client errors', async () => {
    mockClient.embeddings.create.mockImplementation(({ input }) => ({
      data: input.map(() => ({ embedding: [1] })),
    }));
    similarity.mockReturnValue(0.9);
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      embedLlmMap(mappingRequest, mockClient, {
        minSimilarity: 0,
        contextWeight: 0,
      })
    ).rejects.toThrow('LLM down');
  });
});
