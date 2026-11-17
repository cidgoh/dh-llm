import { ZodError } from 'zod';
import { jest } from '@jest/globals';

jest.unstable_mockModule('compute-cosine-similarity', () => ({
  default: jest.fn(),
}));

const {
  generateScoredTermCandidatePairs,
  generateScoredTermCandidatePairCollectionByBatch,
  parseZeroShotCandidateConfidenceOutput,
  zeroShotCandidateConfidenceChatCompletionsAPICall,
  zeroShotCandidateConfidencePrompt,
  default: embedLlmMap,
} = await import('../../src/mappings/embedLlmMap.js');

const { default: similarity } = await import('compute-cosine-similarity');

jest.unstable_unmockModule('compute-cosine-similarity');
const { default: originalSimilarity } = await import(
  'compute-cosine-similarity'
);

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
    expect(prompt).toContain('Input (0 objects):');
    expect(prompt).toContain('[]');
    expect(prompt).toMatchSnapshot();
  });
});

describe('zeroShotCandidateConfidenceChatCompletionsAPICall', () => {
  const mockClient = {
    chat: {
      completions: {
        create: jest.fn(),
      },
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
    mockClient.chat.completions.create.mockResolvedValue({
      choices: [{ message: { content: outputText } }],
    });
    const result = await zeroShotCandidateConfidenceChatCompletionsAPICall(
      prompt,
      mockClient,
      termCandidatePairs
    );
    expect(result).toBe(outputText);
  });

  test('throws if LLM client errors', async () => {
    mockClient.chat.completions.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      zeroShotCandidateConfidenceChatCompletionsAPICall(
        prompt,
        mockClient,
        termCandidatePairs
      )
    ).rejects.toThrow('LLM down');
  });
});

describe('parseZeroShotCandidateConfidenceOutput', () => {
  test('returns parsed and validated scored term-candidate pairs', () => {
    const termCandidatePairs = [
      { term: 'apple', candidate: 'apple' },
      { term: 'apple', candidate: 'grape' },
      { term: 'grapple', candidate: 'grape' },
    ];
    const outputText = JSON.stringify({
      results: [
        { term: 'apple', candidate: 'apple', score: 1 },
        { term: 'apple', candidate: 'grape', score: 0.35 },
        { term: 'grapple', candidate: 'grape', score: 0.85 },
      ],
    });
    expect(
      parseZeroShotCandidateConfidenceOutput(outputText, termCandidatePairs)
    ).toStrictEqual([
      { term: 'apple', candidate: 'apple', score: 1 },
      { term: 'apple', candidate: 'grape', score: 0.35 },
      { term: 'grapple', candidate: 'grape', score: 0.85 },
    ]);
  });

  test('returns an empty list for empty results', () => {
    const outputText = JSON.stringify({
      results: [],
    });
    expect(
      parseZeroShotCandidateConfidenceOutput(outputText, [])
    ).toStrictEqual([]);
  });

  test('throws if output is not valid JSON', () => {
    expect(() =>
      parseZeroShotCandidateConfidenceOutput('not-json', [])
    ).toThrow(SyntaxError);
  });

  test('throws if results do not satisfy the expected shape', () => {
    const termCandidatePairs = [
      {
        term: 'apple',
        candidate: 'apple',
      },
    ];
    const outputText = JSON.stringify({
      // Missing score
      results: termCandidatePairs,
    });
    expect(() =>
      parseZeroShotCandidateConfidenceOutput(outputText, termCandidatePairs)
    ).toThrow(ZodError);
  });

  test.each([-0.1, 1.1])(
    'throws if score is outside the allowed range: %s',
    (score) => {
      const termCandidatePairs = [{ term: 'apple', candidate: 'apple' }];
      const outputText = JSON.stringify({
        results: [
          {
            term: 'apple',
            candidate: 'apple',
            score,
          },
        ],
      });
      expect(() =>
        parseZeroShotCandidateConfidenceOutput(outputText, termCandidatePairs)
      ).toThrow(ZodError);
    }
  );

  test.each([
    { expectedLength: 2, actualLength: 1 },
    { expectedLength: 2, actualLength: 3 },
  ])(
    'throws if results length is $actualLength instead of $expectedLength',
    ({ expectedLength, actualLength }) => {
      const outputText = JSON.stringify({
        results: Array.from({ length: actualLength }, () => ({
          term: 'apple',
          candidate: 'apple',
          score: 1,
        })),
      });
      const termCandidatePairs = Array.from({ length: expectedLength }, () => ({
        term: 'apple',
        candidate: 'apple',
      }));
      expect(() =>
        parseZeroShotCandidateConfidenceOutput(outputText, termCandidatePairs)
      ).toThrow(ZodError);
    }
  );
});

describe('generateScoredTermCandidatePairs', () => {
  const mockClient = {
    chat: {
      completions: {
        create: jest.fn(),
      },
    },
  };

  const prompt = 'Score the following term-candidate pairs.';
  const termCandidatePairs = [
    { term: 'blood sugar check', candidate: 'Glucose monitoring' },
  ];
  const scoredTermCandidatePairs = [
    { term: 'blood sugar check', candidate: 'Glucose monitoring', score: 0.95 },
  ];

  // eslint-disable-next-line jsdoc/require-jsdoc
  const mockResponse = (content) => ({
    choices: [{ message: { content } }],
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  test('returns parsed scored pairs on first attempt', async () => {
    mockClient.chat.completions.create.mockResolvedValueOnce(
      mockResponse(JSON.stringify({ results: scoredTermCandidatePairs }))
    );
    const result = await generateScoredTermCandidatePairs(
      prompt,
      termCandidatePairs,
      mockClient,
      3
    );
    expect(result).toStrictEqual(scoredTermCandidatePairs);
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(1);
  });

  test('retries after invalid Zod output', async () => {
    mockClient.chat.completions.create
      .mockResolvedValueOnce(mockResponse(JSON.stringify({ results: [] })))
      .mockResolvedValueOnce(
        mockResponse(JSON.stringify({ results: scoredTermCandidatePairs }))
      );
    const result = await generateScoredTermCandidatePairs(
      prompt,
      termCandidatePairs,
      mockClient,
      3
    );
    expect(result).toStrictEqual(scoredTermCandidatePairs);
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(2);
  });

  test('retries after LLM client errors', async () => {
    mockClient.chat.completions.create
      .mockRejectedValueOnce(new Error('LLM down'))
      .mockResolvedValueOnce(
        mockResponse(JSON.stringify({ results: scoredTermCandidatePairs }))
      );
    const result = await generateScoredTermCandidatePairs(
      prompt,
      termCandidatePairs,
      mockClient,
      3
    );
    expect(result).toStrictEqual(scoredTermCandidatePairs);
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(2);
  });

  test('throws after exhausting all attempts', async () => {
    mockClient.chat.completions.create.mockResolvedValue(
      mockResponse(JSON.stringify({ results: [] }))
    );
    await expect(
      generateScoredTermCandidatePairs(
        prompt,
        termCandidatePairs,
        mockClient,
        3
      )
    ).rejects.toBeInstanceOf(ZodError);
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(3);
  });

  test('respects custom maxAttempts', async () => {
    mockClient.chat.completions.create.mockResolvedValue(
      mockResponse(JSON.stringify({ results: [] }))
    );
    await expect(
      generateScoredTermCandidatePairs(
        prompt,
        termCandidatePairs,
        mockClient,
        5
      )
    ).rejects.toBeInstanceOf(ZodError);
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(5);
  });
});

describe('generateScoredTermCandidatePairCollectionByBatch', () => {
  const mockClient = {
    chat: {
      completions: {
        create: jest.fn(),
      },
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
      mockClient.chat.completions.create.mockResolvedValueOnce({
        choices: [
          { message: { content: JSON.stringify({ results: response }) } },
        ],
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
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(4);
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
    expect(mockClient.chat.completions.create).not.toHaveBeenCalled();
  });

  test('throws if LLM client errors', async () => {
    mockClient.chat.completions.create.mockRejectedValue(new Error('LLM down'));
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
    mockClient.chat.completions.create.mockImplementation(async () => {
      activeCalls += 1;
      maxActiveCalls = Math.max(maxActiveCalls, activeCalls);
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
      activeCalls -= 1;
      return {
        choices: [
          {
            message: {
              content: JSON.stringify({
                // Stub result
                results: [{ term: 'a', candidate: 'A', score: 1 }],
              }),
            },
          },
        ],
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
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(9);
    expect(maxActiveCalls).toBe(2);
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
      chat: {
        completions: {
          create: jest.fn(),
        },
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
      mockClient.chat.completions.create.mockResolvedValueOnce({
        choices: [
          { message: { content: JSON.stringify({ results: response }) } },
        ],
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
          term: 'cholesterol test',
          candidate: 'Blood test',
          score: 0.7,
        },
        {
          term: 'BS check',
          candidate: 'Blood test',
          score: 0.8,
        },
        {
          term: 'BS check',
          candidate: 'Glucose monitoring',
          score: 0.7,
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
          term: 'cholesterol test',
          candidate: 'Blood test',
          score: 0.8,
        },
        {
          term: 'BS check',
          candidate: 'Blood test',
          score: 0.85,
        },
        {
          term: 'BS check',
          candidate: 'Glucose monitoring',
          score: 0.9,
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
      'cholesterol test': ['Lipid profile', 'Blood test'],
      'BS check': ['Blood test', 'Glucose monitoring'],
    });
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(2);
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
    expect(mockClient.chat.completions.create).not.toHaveBeenCalled();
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
    expect(mockClient.chat.completions.create).not.toHaveBeenCalled();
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
    mockClient.chat.completions.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      embedLlmMap(mappingRequest, mockClient, {
        minSimilarity: 0,
        contextWeight: 0,
      })
    ).rejects.toThrow('LLM down');
  });
});
