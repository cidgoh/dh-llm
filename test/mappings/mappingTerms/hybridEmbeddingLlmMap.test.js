import { jest } from '@jest/globals';
import { ZodError } from 'zod';
import { simpleMappingTerms } from '../../fixtures/sharedFixtures';
import MappingTermsResultsSchema from '../../../src/schemas/mappingTermsResultsSchema.zod';

jest.unstable_mockModule('compute-cosine-similarity', () => ({
  default: jest.fn(),
}));

const {
  averageZeroShotConfidenceOutputs,
  batchRerankCandidatesWithLLM,
  bucketSortCandidateConfidences,
  callLLMWithFixedKeysAndValues,
  embedLlmMap,
  flattenCandidates,
  retrieveCandidatesWithEmbeddings,
  zeroShotCandidateConfidenceOpenAICall,
  zeroShotCandidateConfidenceOutputSchema,
  zeroShotCandidateConfidencePrompt,
  zeroShotCandidateConfidenceWithLLM,
  zeroShotBatchRerankPerKeyOutputSchema,
  zeroShotBatchRerankPrompt,
  default: hybridEmbeddingLlmMap,
} = await import('../../../src/mappings/mappingTerms/hybridEmbeddingLlmMap');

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

describe('flattenCandidates', () => {
  test('flattens a simple object correctly', () => {
    const input = {
      key1: ['a', 'b'],
      key2: ['c'],
    };
    const output = flattenCandidates(input);
    expect(output).toEqual([
      { key: 'key1', candidate: 'a' },
      { key: 'key1', candidate: 'b' },
      { key: 'key2', candidate: 'c' },
    ]);
  });

  test('handles empty input object', () => {
    expect(flattenCandidates({})).toEqual([]);
  });

  test('handles empty arrays for keys', () => {
    const input = {
      key1: [],
      key2: ['a'],
    };
    const output = flattenCandidates(input);
    expect(output).toEqual([{ key: 'key2', candidate: 'a' }]);
  });

  test('does not mutate input object', () => {
    const input = {
      key1: ['a', 'b'],
    };
    const clone = JSON.parse(JSON.stringify(input));
    flattenCandidates(input);
    expect(input).toEqual(clone);
  });

  test('preserves key grouping correctly', () => {
    const input = {
      k1: ['a', 'b'],
      k2: ['a'],
    };
    const output = flattenCandidates(input);
    const k1Items = output.filter((x) => x.key === 'k1');
    const k2Items = output.filter((x) => x.key === 'k2');
    expect(k1Items).toHaveLength(2);
    expect(k2Items).toHaveLength(1);
  });

  test('preserves deterministic ordering (key/candidate order)', () => {
    const input = {
      b: ['2', '3'],
      a: ['1'],
    };
    const output = flattenCandidates(input);
    expect(output).toEqual([
      { key: 'b', candidate: '2' },
      { key: 'b', candidate: '3' },
      { key: 'a', candidate: '1' },
    ]);
  });

  test('returns new references (no shared array mutation)', () => {
    const input = {
      key1: ['a'],
    };
    const output = flattenCandidates(input);
    expect(output[0]).not.toBe(input.key1[0]);
  });
});

// Similar to zeroShotPrompt tests due to similar fn code
describe('zeroShotCandidateConfidencePrompt', () => {
  test('returns string with flattened candidates obj and slot desc', () => {
    const flattenedCandidates = [
      { key: 'blood sugar check', candidate: 'Glucose monitoring' },
      { key: 'blood sugar check', candidate: 'HbA1c test' },
      { key: 'blood sugar check', candidate: 'Fasting blood glucose' },
      { key: 'blood sugar check', candidate: 'Insulin test' },
      { key: 'blood sugar check', candidate: 'Lipid profile' },
      { key: 'cholesterol test', candidate: 'Lipid profile' },
      { key: 'cholesterol test', candidate: 'LDL cholesterol test' },
      { key: 'cholesterol test', candidate: 'HDL cholesterol test' },
      { key: 'cholesterol test', candidate: 'Triglyceride test' },
      { key: 'cholesterol test', candidate: 'Glucose monitoring' },
    ];
    const slotDescription =
      'Medical tests used to evaluate a patient’s health status.';
    const prompt = zeroShotCandidateConfidencePrompt(
      flattenedCandidates,
      slotDescription
    );
    expect(prompt).toContain(slotDescription);
    expect(typeof prompt).toBe('string');
    flattenedCandidates.forEach(({ key, candidate }) => {
      expect(prompt).toContain(key);
      expect(prompt).toContain(candidate);
    });
    expect(prompt).toMatchSnapshot();
  });

  test('empty candidates and slot desc still generate a valid string', () => {
    const prompt1 = zeroShotCandidateConfidencePrompt([], []);
    const prompt2 = zeroShotCandidateConfidencePrompt(
      [{ key: 'x', candidates: [] }],
      []
    );
    expect(typeof prompt1).toBe('string');
    expect(typeof prompt2).toBe('string');
    [prompt1, prompt2].forEach((prompt) => {
      expect(prompt).toContain(
        'The input describes the following type of data:'
      );
      expect(prompt).toContain('Input:');
      expect(prompt).toMatchSnapshot();
    });
  });
});

describe('zeroShotCandidateConfidenceOpenAICall', () => {
  const mockClient = {
    responses: {
      create: jest.fn(),
    },
  };
  const prompt = 'some prompt';
  const flattenedCandidates = [
    { key: 'apple', candidate: 'apple' },
    { key: 'apple', candidate: 'grape' },
    { key: 'apple', candidate: 'melon' },
    { key: 'apple', candidate: 'banana' },
    { key: 'grapple', candidate: 'grape' },
    { key: 'grapple', candidate: 'apple' },
    { key: 'grapple', candidate: 'melon' },
    { key: 'grapple', candidate: 'banana' },
    { key: 'banana', candidate: 'banana' },
    { key: 'banana', candidate: 'apple' },
    { key: 'banana', candidate: 'grape' },
    { key: 'banana', candidate: 'melon' },
  ];

  afterEach(() => {
    jest.clearAllMocks();
  });

  test('returns output_text as-is from the LLM client', async () => {
    mockClient.responses.create.mockResolvedValue({
      // Let's just sort the arrays for this example
      output_text: JSON.stringify({
        results: [
          { key: 'apple', candidate: 'apple', confidence: 1.0 },
          { key: 'apple', candidate: 'grape', confidence: 0.35 },
          { key: 'apple', candidate: 'melon', confidence: 0.25 },
          { key: 'apple', candidate: 'banana', confidence: 0.4 },
          { key: 'grapple', candidate: 'grape', confidence: 0.85 },
          { key: 'grapple', candidate: 'apple', confidence: 0.8 },
          { key: 'grapple', candidate: 'melon', confidence: 0.2 },
          { key: 'grapple', candidate: 'banana', confidence: 0.3 },
          { key: 'banana', candidate: 'banana', confidence: 1.0 },
          { key: 'banana', candidate: 'apple', confidence: 0.4 },
          { key: 'banana', candidate: 'grape', confidence: 0.3 },
          { key: 'banana', candidate: 'melon', confidence: 0.35 },
        ],
      }),
    });
    const result = await zeroShotCandidateConfidenceOpenAICall(
      prompt,
      mockClient,
      flattenedCandidates
    );
    expect(result).toEqual([
      { key: 'apple', candidate: 'apple', confidence: 1.0 },
      { key: 'apple', candidate: 'grape', confidence: 0.35 },
      { key: 'apple', candidate: 'melon', confidence: 0.25 },
      { key: 'apple', candidate: 'banana', confidence: 0.4 },
      { key: 'grapple', candidate: 'grape', confidence: 0.85 },
      { key: 'grapple', candidate: 'apple', confidence: 0.8 },
      { key: 'grapple', candidate: 'melon', confidence: 0.2 },
      { key: 'grapple', candidate: 'banana', confidence: 0.3 },
      { key: 'banana', candidate: 'banana', confidence: 1.0 },
      { key: 'banana', candidate: 'apple', confidence: 0.4 },
      { key: 'banana', candidate: 'grape', confidence: 0.3 },
      { key: 'banana', candidate: 'melon', confidence: 0.35 },
    ]);
  });

  test('throws if LLM client errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      zeroShotCandidateConfidenceOpenAICall(
        prompt,
        mockClient,
        flattenedCandidates
      )
    ).rejects.toThrow('LLM down');
  });

  test('throws if output_text is invalid JSON', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: 'not-json',
    });

    await expect(
      zeroShotCandidateConfidenceOpenAICall(
        prompt,
        mockClient,
        flattenedCandidates
      )
    ).rejects.toThrow();
  });

  test('rejects invalid schema output from LLM (zod integration)', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        results: [
          { key: 'apple', candidate: 'apple' },
          // missing confidence → invalid
        ],
      }),
    });
    await expect(
      zeroShotCandidateConfidenceOpenAICall(
        prompt,
        mockClient,
        flattenedCandidates
      )
    ).rejects.toThrow(ZodError);
  });

  test('handles empty inputs gracefully', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: '{ "results": [] }',
    });
    const result = await zeroShotCandidateConfidenceOpenAICall(
      '',
      mockClient,
      []
    );
    expect(result).toEqual([]);
  });

  test('builds correct schema from flattened candidates', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: '{ "results" : [] }',
    });

    await zeroShotCandidateConfidenceOpenAICall(
      prompt,
      mockClient,
      flattenedCandidates
    );

    const callArgs = mockClient.responses.create.mock.calls[0][0];
    const { schema } = callArgs.text.format;

    expect(schema.required).toEqual(['results']);
    expect(schema.properties.results.minItems).toEqual(
      flattenedCandidates.length
    );
    expect(schema.properties.results.maxItems).toEqual(
      flattenedCandidates.length
    );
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
});

// Similar to bucketizeSimilarities tests due to similar fn code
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
  let someMappingTerms;
  let mockClient;

  beforeEach(() => {
    someMappingTerms = {
      ...simpleMappingTerms,
      slot: 'some slot name',
      terms: { canonical: [], synonyms: [] },
    };
    jest.clearAllMocks();
    mockClient = {
      embeddings: {
        // eslint-disable-next-line
        create: ({ input }) => ({
          data: input.map(() => ({
            embedding: [0],
          })),
        }),
      },
      responses: { create: jest.fn() },
    };
    similarity.mockImplementation(() => 1);
  });

  // eslint-disable-next-line
  const mockLLMResponse = (results) => ({
    output_text: JSON.stringify({ results }),
  });

  test('returns correct results for valid LLM response', async () => {
    someMappingTerms.terms.canonical = ['apple', 'banana'];
    someMappingTerms.terms.synonyms = ['melon'];
    const slotPermissibleVals = ['a', 'g', 'b'];
    mockClient.responses.create.mockResolvedValue(
      mockLLMResponse([
        { key: 'apple', candidate: 'a', confidence: 0.9 },
        { key: 'apple', candidate: 'g', confidence: 0.8 },
        { key: 'apple', candidate: 'b', confidence: 0.7 },
        { key: 'banana', candidate: 'b', confidence: 0.95 },
        { key: 'banana', candidate: 'a', confidence: 0.8 },
        { key: 'banana', candidate: 'g', confidence: 0.6 },
        { key: 'melon', candidate: 'a', confidence: 0.9 },
        { key: 'melon', candidate: 'g', confidence: 0.85 },
        { key: 'melon', candidate: 'b', confidence: 0.7 },
      ])
    );
    const result = await embedLlmMap(
      someMappingTerms,
      slotPermissibleVals,
      'A description!',
      mockClient
    );
    expect(mockClient.responses.create).toHaveBeenCalled();
    expect(() => MappingTermsResultsSchema.parse(result)).not.toThrow();
    const { results: canonicalResults } = result.find(
      (r) => r.category === 'canonical'
    );
    expect(canonicalResults).toEqual([
      { input: 'apple', output: ['a', 'g', 'b'], transformed: true },
      { input: 'banana', output: ['b', 'a', 'g'], transformed: true },
    ]);
    const { results: synonymsResults } = result.find(
      (r) => r.category === 'synonyms'
    );
    expect(synonymsResults).toEqual([
      { input: 'melon', output: ['a', 'g', 'b'], transformed: true },
    ]);
  });

  test('respects topN after bucket sorting', async () => {
    someMappingTerms.terms.canonical = ['apple'];
    const slotPermissibleVals = ['a', 'b', 'g'];
    mockClient.responses.create.mockResolvedValue(
      mockLLMResponse([
        { key: 'apple', candidate: 'a', confidence: 0.9 },
        { key: 'apple', candidate: 'g', confidence: 0.85 },
        { key: 'apple', candidate: 'b', confidence: 0.8 },
      ])
    );
    const result = await embedLlmMap(
      someMappingTerms,
      slotPermissibleVals,
      'A description!',
      mockClient,
      2
    );
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results[0].output).toEqual(['a', 'b']);
  });

  test('returns embeddings if LLM returns malformed structure', async () => {
    someMappingTerms.terms.canonical = ['apple'];
    const slotPermissibleVals = ['a', 'g', 'b'];
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({ results: 'invalid' }),
    });
    const result = await embedLlmMap(
      someMappingTerms,
      slotPermissibleVals,
      'A description!',
      mockClient
    );
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results[0].output).toEqual(['a', 'g', 'b']);
  });

  test('falls back when LLM returns empty confidences for a term', async () => {
    someMappingTerms.terms.canonical = ['apple'];
    const slotPermissibleVals = ['a', 'g', 'b'];
    mockClient.responses.create.mockResolvedValue(mockLLMResponse([]));
    const result = await embedLlmMap(
      someMappingTerms,
      slotPermissibleVals,
      'A description!',
      mockClient
    );
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results[0].output).toEqual(['a', 'g', 'b']);
  });

  test('falls back to original term if no candidates exist', async () => {
    someMappingTerms.terms.canonical = ['apple'];
    const slotPermissibleVals = ['a', 'g', 'b'];
    mockClient.responses.create.mockResolvedValue(mockLLMResponse([]));
    const result = await embedLlmMap(
      someMappingTerms,
      slotPermissibleVals,
      'A description!',
      mockClient,
      5,
      5,
      // Filters out all candidates
      1.1
    );
    const { results } = result.find((r) => r.category === 'canonical');
    expect(results[0]).toEqual({
      input: 'apple',
      output: ['apple'],
      transformed: false,
    });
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
    expect(prompt).toMatchSnapshot();
  });

  test('empty candidates and slot desc still generate a valid string', () => {
    const prompt1 = zeroShotBatchRerankPrompt({}, []);
    const prompt2 = zeroShotBatchRerankPrompt({ x: [] }, []);
    expect(typeof prompt1).toBe('string');
    expect(typeof prompt2).toBe('string');
    [prompt1, prompt2].forEach((prompt) => {
      expect(prompt).toContain('The input strings represent:');
      expect(prompt).toContain('Input:');
      expect(prompt).toMatchSnapshot();
    });
  });
});

describe('callLLMWithFixedKeysAndValues', () => {
  const mockClient = {
    responses: {
      create: jest.fn(),
    },
  };
  const prompt = 'some prompt';
  const candidates = {
    apple: ['apple', 'grape', 'melon', 'banana'],
    grapple: ['grape', 'apple', 'melon', 'banana'],
    banana: ['banana', 'apple', 'grape', 'melon'],
  };

  afterEach(() => {
    jest.clearAllMocks();
  });

  test('returns output_text as-is from the LLM client', async () => {
    mockClient.responses.create.mockResolvedValue({
      // Let's just sort the arrays for this example
      output_text: JSON.stringify({
        apple: ['apple', 'banana', 'grape', 'melon'],
        grapple: ['apple', 'banana', 'grape', 'melon'],
        banana: ['apple', 'banana', 'grape', 'melon'],
      }),
    });
    const result = await callLLMWithFixedKeysAndValues(
      prompt,
      mockClient,
      candidates
    );
    expect(result).toEqual({
      apple: ['apple', 'banana', 'grape', 'melon'],
      grapple: ['apple', 'banana', 'grape', 'melon'],
      banana: ['apple', 'banana', 'grape', 'melon'],
    });
  });

  test('throws if LLM client errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      callLLMWithFixedKeysAndValues(prompt, mockClient, candidates)
    ).rejects.toThrow('LLM down');
  });

  test('throws if output_text is invalid JSON', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: 'not-json',
    });

    await expect(
      callLLMWithFixedKeysAndValues(prompt, mockClient, candidates)
    ).rejects.toThrow();
  });

  test('handles empty inputs gracefully', async () => {
    mockClient.responses.create.mockResolvedValue({ output_text: '{}' });
    const result = await callLLMWithFixedKeysAndValues('', mockClient, {});
    expect(result).toEqual({});
  });

  test('builds correct schema from candidates', async () => {
    mockClient.responses.create.mockResolvedValue({ output_text: '{}' });

    await callLLMWithFixedKeysAndValues(prompt, mockClient, candidates);

    const callArgs = mockClient.responses.create.mock.calls[0][0];
    const { schema } = callArgs.text.format;

    expect(schema.required).toEqual(Object.keys(candidates));
    expect(schema.properties.apple.minItems).toBe(4);
    expect(schema.properties.apple.maxItems).toBe(4);
    expect(schema.properties.apple.items.enum).toEqual(candidates.apple);
  });
});

describe('zeroShotBatchRerankPerKeyOutputSchema', () => {
  const candidateList = ['Glucose monitoring', 'HbA1c test', 'Lipid profile'];
  const schema = zeroShotBatchRerankPerKeyOutputSchema(candidateList);

  test('empty list passes', () => {
    const anotherSchema = zeroShotBatchRerankPerKeyOutputSchema([]);
    expect(() => anotherSchema.parse([])).not.toThrow();
  });

  test('valid permutations pass', () => {
    expect(() =>
      schema.parse(['Glucose monitoring', 'HbA1c test', 'Lipid profile'])
    ).not.toThrow();
    expect(() =>
      schema.parse(['HbA1c test', 'Glucose monitoring', 'Lipid profile'])
    ).not.toThrow();
    expect(() =>
      schema.parse(['Lipid profile', 'HbA1c test', 'Glucose monitoring'])
    ).not.toThrow();
  });

  test('wrong type fails', () => {
    const anotherSchema = zeroShotBatchRerankPerKeyOutputSchema([
      'Glucose monitoring',
    ]);
    expect(() => anotherSchema.parse('Glucose monitoring')).toThrow();
  });

  test('missing value fails', () => {
    expect(() => schema.parse(['Glucose monitoring', 'HbA1c test'])).toThrow();
  });

  test('extra values disallowed', () => {
    expect(() =>
      schema.parse(['Glucose monitoring', 'HbA1c test', 'Lipid profile', 'foo'])
    ).toThrow();
  });

  test('duplicate values disallowed', () => {
    expect(() =>
      schema.parse([
        'Glucose monitoring',
        'Glucose monitoring',
        'Lipid profile',
      ])
    ).toThrow();
  });
});

describe('batchRerankCandidatesWithLLM', () => {
  const mockClient = {
    responses: {
      create: jest.fn(),
    },
  };
  const slotName = 'Medical Test Names';
  const slotDescription =
    'Medical tests used to evaluate a patient’s health status.';
  const candidates = {
    'blood sugar check': [
      'Glucose monitoring',
      'Blood test',
      'Insulin test',
      'Fasting blood glucose',
      'Hemoglobin A1c',
    ],
    'cholesterol test': [
      'Lipid profile',
      'Triglyceride test',
      'HDL cholesterol test',
      'LDL cholesterol test',
      'Blood test',
    ],
    'BS check': [
      'Blood test',
      'Glucose monitoring',
      'Random blood sugar',
      'Fasting blood glucose',
      'HbA1c test',
    ],
  };
  const rerankedCandidates = {
    'blood sugar check': [
      'Glucose monitoring',
      'Fasting blood glucose',
      'Hemoglobin A1c',
      'Blood test',
      'Insulin test',
    ],
    'cholesterol test': [
      'Lipid profile',
      'HDL cholesterol test',
      'LDL cholesterol test',
      'Triglyceride test',
      'Blood test',
    ],
    'BS check': [
      'Glucose monitoring',
      'Blood test',
      'Fasting blood glucose',
      'HbA1c test',
      'Random blood sugar',
    ],
  };

  afterEach(() => {
    jest.clearAllMocks();
  });

  test('returns correct results for valid LLM response', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify(rerankedCandidates),
    });
    const result = await batchRerankCandidatesWithLLM(
      candidates,
      slotName,
      slotDescription,
      mockClient
    );
    expect(Object.keys(result).sort()).toEqual(Object.keys(candidates).sort());
    const flatOriginal = Object.values(candidates).flat();
    const flatResult = Object.values(result).flat();
    expect(flatResult.sort()).toEqual(flatOriginal.sort());
    expect(result['blood sugar check']).toEqual(
      rerankedCandidates['blood sugar check']
    );
    expect(result['cholesterol test']).toEqual(
      rerankedCandidates['cholesterol test']
    );
    expect(result['BS check']).toEqual(rerankedCandidates['BS check']);
  });

  test('handles empty candidates obj gracefully', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({}),
    });
    const result = await batchRerankCandidatesWithLLM(
      {},
      slotName,
      slotDescription,
      mockClient
    );
    expect(result).toEqual({});
  });

  test('handles empty candidate lists gracefully', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({ ...rerankedCandidates, 'BS check': [] }),
    });
    const result = await batchRerankCandidatesWithLLM(
      { ...candidates, 'BS check': [] },
      slotName,
      slotDescription,
      mockClient
    );
    expect(result['blood sugar check']).toEqual(
      rerankedCandidates['blood sugar check']
    );
    expect(result['cholesterol test']).toEqual(
      rerankedCandidates['cholesterol test']
    );
    expect(result['BS check']).toEqual([]);
  });

  test('falls back to candidate list for invalid outputs', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        'blood sugar check': 'not-an-array',
        'cholesterol test': rerankedCandidates['cholesterol test'],
        'BS check': [],
      }),
    });
    const result = await batchRerankCandidatesWithLLM(
      candidates,
      slotName,
      slotDescription,
      mockClient
    );
    expect(result['blood sugar check']).toEqual(
      candidates['blood sugar check']
    );
    expect(result['cholesterol test']).toEqual(
      rerankedCandidates['cholesterol test']
    );
    expect(result['BS check']).toEqual(candidates['BS check']);
  });

  test('throws if LLM client errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      batchRerankCandidatesWithLLM(
        candidates,
        slotName,
        slotDescription,
        mockClient
      )
    ).rejects.toThrow('LLM down');
  });
});

describe('hybridEmbeddingLlmMap', () => {
  let someMappingTerms;
  let mockClient;

  beforeEach(() => {
    someMappingTerms = {
      ...simpleMappingTerms,
      slot: 'some slot name',
      // Only modify these values in tests
      terms: { canonical: [], synonyms: [] },
    };

    jest.clearAllMocks();
    mockClient = {
      embeddings: {
        // eslint-disable-next-line
        create: ({ input }) => ({
          // eslint-disable-next-line no-unused-vars
          data: input.map((_) => ({
            // All embeddings can just be this default val
            embedding: [0],
          })),
        }),
      },
      // Need to actually mock this
      responses: { create: jest.fn() },
    };
    // Prevent minSimilarity from dropping terms
    // eslint-disable-next-line no-unused-vars
    similarity.mockImplementation((_, __) => 1);
  });

  test('returns correct results for valid LLM response', async () => {
    someMappingTerms.terms.canonical = ['apple', 'banana'];
    someMappingTerms.terms.synonyms = ['melon'];
    const slotPermissibleVals = ['a', 'g', 'b'];
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        apple: ['a', 'g', 'b'],
        banana: ['b', 'a', 'g'],
        melon: ['a', 'g', 'b'],
      }),
    });
    const result = await hybridEmbeddingLlmMap(
      someMappingTerms,
      slotPermissibleVals,
      'A description!',
      mockClient
    );
    expect(mockClient.responses.create).toHaveBeenCalled();
    expect(() => MappingTermsResultsSchema.parse(result)).not.toThrow();
    expect(result).toHaveLength(Object.keys(someMappingTerms.terms).length);
    const { results: canonicalResults } = result.find(
      (r) => r.category === 'canonical'
    );
    expect(canonicalResults).toEqual([
      {
        input: 'apple',
        output: ['a', 'g', 'b'],
        transformed: true,
      },
      {
        input: 'banana',
        output: ['b', 'a', 'g'],
        transformed: true,
      },
    ]);
    const { results: synonymsResults } = result.find(
      (r) => r.category === 'synonyms'
    );
    expect(synonymsResults).toEqual([
      {
        input: 'melon',
        output: ['a', 'g', 'b'],
        transformed: true,
      },
    ]);
  });

  test('respects topN', async () => {
    someMappingTerms.terms.canonical = ['apple', 'banana'];
    someMappingTerms.terms.synonyms = ['melon'];
    const slotPermissibleVals = ['a', 'b', 'g'];
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        apple: ['a', 'g', 'b'],
        banana: ['b', 'a', 'g'],
        melon: ['a', 'g', 'b'],
      }),
    });
    const result = await hybridEmbeddingLlmMap(
      someMappingTerms,
      slotPermissibleVals,
      'A description!',
      mockClient,
      2
    );
    const { results: canonicalResults } = result.find(
      (r) => r.category === 'canonical'
    );
    expect(canonicalResults).toEqual([
      {
        input: 'apple',
        output: ['a', 'g'],
        transformed: true,
      },
      {
        input: 'banana',
        output: ['b', 'a'],
        transformed: true,
      },
    ]);
    const { results: synonymsResults } = result.find(
      (r) => r.category === 'synonyms'
    );
    expect(synonymsResults).toEqual([
      {
        input: 'melon',
        output: ['a', 'g'],
        transformed: true,
      },
    ]);
  });

  test('falls back to retrieval order if rerank fails', async () => {
    someMappingTerms.terms.canonical = ['apple', 'banana'];
    someMappingTerms.terms.synonyms = ['melon'];
    // retrieval step should just return slotPermissibleVals, based on our mocks
    const slotPermissibleVals = ['a', 'g', 'b'];
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        apple: 'not',
        banana: 'valid',
        melon: 'values!',
      }),
    });
    const result = await hybridEmbeddingLlmMap(
      someMappingTerms,
      slotPermissibleVals,
      'A description!',
      mockClient
    );
    const { results: canonicalResults } = result.find(
      (r) => r.category === 'canonical'
    );
    expect(canonicalResults).toEqual([
      {
        input: 'apple',
        output: ['a', 'g', 'b'],
        transformed: true,
      },
      {
        input: 'banana',
        output: ['a', 'g', 'b'],
        transformed: true,
      },
    ]);
    const { results: synonymsResults } = result.find(
      (r) => r.category === 'synonyms'
    );
    expect(synonymsResults).toEqual([
      {
        input: 'melon',
        output: ['a', 'g', 'b'],
        transformed: true,
      },
    ]);
  });

  test('falls back to original term if no candidates', async () => {
    someMappingTerms.terms.canonical = ['apple', 'banana'];
    someMappingTerms.terms.synonyms = ['melon'];
    const slotPermissibleVals = ['a', 'g', 'b'];
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        apple: 'not',
        banana: 'valid',
        melon: 'values!',
      }),
    });
    const result = await hybridEmbeddingLlmMap(
      someMappingTerms,
      slotPermissibleVals,
      'A description!',
      mockClient,
      99,
      99,
      // All candidates should be filtered out
      1.1
    );
    const { results: canonicalResults } = result.find(
      (r) => r.category === 'canonical'
    );
    expect(canonicalResults).toEqual([
      {
        input: 'apple',
        output: ['apple'],
        transformed: false,
      },
      {
        input: 'banana',
        output: ['banana'],
        transformed: false,
      },
    ]);
    const { results: synonymsResults } = result.find(
      (r) => r.category === 'synonyms'
    );
    expect(synonymsResults).toEqual([
      {
        input: 'melon',
        output: ['melon'],
        transformed: false,
      },
    ]);
  });

  test('propagates errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      hybridEmbeddingLlmMap(
        someMappingTerms,
        ['apple', 'banana', 'grape'],
        'A description!',
        mockClient
      )
    ).rejects.toThrow('LLM down');
  });
});
