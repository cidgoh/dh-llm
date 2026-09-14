import { jest } from '@jest/globals';
import { ZodError } from 'zod';
import fc from 'fast-check';
import llmMap, {
  aggregateTermCandidateScores,
  batchTerms,
  generateTermCandidateSamplesByBatch,
  normalizedBordaScoreTermCandidates,
  parseZeroShotCandidateMapOutput,
  rankAggregatedTermCandidateScores,
  zeroShotCandidateMapResponsesAPICall,
  zeroShotCandidateMapPrompt,
} from '../../../src/mappings/mappingTerms/llmMapping.js';
import { arbTermCandidatesFixture } from '../../fixtures/sharedFixtures.js';

describe('zeroShotCandidateMapPrompt', () => {
  test('default prompt construction', () => {
    const inputTerms = ['blood sugar check', 'cholesterol test'];
    const targetTerms = ['Glucose monitoring', 'Lipid profile', 'Blood test'];
    const fieldDescription =
      'Medical tests used to evaluate a patient’s health status.';
    const prompt = zeroShotCandidateMapPrompt(
      inputTerms,
      targetTerms,
      fieldDescription
    );
    expect(prompt).toContain(fieldDescription);
    inputTerms.forEach((term) => {
      expect(prompt).toContain(term);
    });
    targetTerms.forEach((term) => {
      expect(prompt).toContain(term);
    });
    expect(prompt).toContain('up to 3 results');
    expect(prompt).toMatchSnapshot();
  });

  test('custom topN', () => {
    const inputTerms = ['x'];
    const targetTerms = ['y'];
    const fieldDescription = 'z';
    const prompt = zeroShotCandidateMapPrompt(
      inputTerms,
      targetTerms,
      fieldDescription,
      5
    );
    expect(prompt).toContain('up to 5 results');
    expect(prompt).toMatchSnapshot();
  });

  test('empty values', () => {
    let prompt;
    expect(() => {
      prompt = zeroShotCandidateMapPrompt([], [], '', 2);
    }).not.toThrow();
    expect(typeof prompt).toBe('string');
    expect(prompt).toContain(
      'The input strings represent the following type of data:'
    );
    expect(prompt).toContain('Input strings:');
    expect(prompt).toContain('Target vocabulary:');
    expect(prompt).toContain('up to 2 results');
    expect(prompt).toMatchSnapshot();
  });
});

describe('zeroShotCandidateMapResponsesAPICall', () => {
  const mockClient = {
    responses: {
      create: jest.fn(),
    },
  };
  const topN = 2;
  const prompt = 'some prompt';

  afterEach(() => {
    jest.clearAllMocks();
  });

  test('calls Responses API with expected request', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: '{}',
    });
    await zeroShotCandidateMapResponsesAPICall(prompt, mockClient, topN);
    expect(mockClient.responses.create).toHaveBeenCalledWith({
      model: 'gpt-5-mini',
      input: prompt,
      text: {
        format: {
          name: 'zeroShotCandidateMapResponsesAPICall',
          type: 'json_schema',
          schema: {
            type: 'object',
            properties: {},
            additionalProperties: {
              type: 'array',
              items: { type: 'string' },
              minItems: 0,
              maxItems: topN,
            },
          },
        },
        verbosity: 'low',
      },
    });
  });

  test('returns output_text as-is from the LLM client', async () => {
    const outputText = JSON.stringify({
      'blood sugar check': ['Glucose monitoring', 'Blood test'],
      'cholesterol test': ['Lipid profile'],
    });
    mockClient.responses.create.mockResolvedValue({
      output_text: outputText,
    });
    const result = await zeroShotCandidateMapResponsesAPICall(
      prompt,
      mockClient,
      topN
    );
    expect(result).toStrictEqual(outputText);
  });

  test('propagates LLM client errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      zeroShotCandidateMapResponsesAPICall(prompt, mockClient, topN)
    ).rejects.toThrow('LLM down');
  });
});

describe('parseZeroShotCandidateMapOutput', () => {
  test('parses valid term candidates', () => {
    const outputText = JSON.stringify({
      canada: ['Canada', 'CAN'],
      usa: ['United States'],
    });
    const result = parseZeroShotCandidateMapOutput(outputText, 3);
    expect(result).toStrictEqual({
      canada: ['Canada', 'CAN'],
      usa: ['United States'],
    });
  });

  test('accepts exactly topN candidates', () => {
    const outputText = JSON.stringify({
      canada: ['Canada', 'CAN', 'Canadian'],
    });
    const result = parseZeroShotCandidateMapOutput(outputText, 3);
    expect(result).toStrictEqual({
      canada: ['Canada', 'CAN', 'Canadian'],
    });
  });

  test('rejects more than topN candidates', () => {
    const outputText = JSON.stringify({
      canada: ['Canada', 'CAN', 'Canadian', 'CA'],
    });
    expect(() => parseZeroShotCandidateMapOutput(outputText, 3)).toThrow(
      ZodError
    );
  });

  test('rejects invalid term candidate shape', () => {
    const outputText = JSON.stringify({
      canada: 'Canada',
    });
    expect(() => parseZeroShotCandidateMapOutput(outputText, 3)).toThrow(
      ZodError
    );
  });

  test('rejects malformed JSON', () => {
    const outputText = '{"canada": ["Canada"]';
    expect(() => parseZeroShotCandidateMapOutput(outputText, 3)).toThrow(
      SyntaxError
    );
  });

  test('accepts empty term candidates', () => {
    const result = parseZeroShotCandidateMapOutput('{}', 3);
    expect(result).toStrictEqual({});
  });
});

describe('normalizedBordaScoreTermCandidates', () => {
  test('single term single candidate', () => {
    const termCandidates = {
      canada: ['Canada'],
    };
    const result = normalizedBordaScoreTermCandidates(termCandidates);
    expect(result).toStrictEqual([
      {
        term: 'canada',
        candidate: 'Canada',
        score: 1,
      },
    ]);
  });

  test('single term multiple candidates', () => {
    const termCandidates = {
      canada: ['Canada', 'CAN', 'Canadian'],
    };
    const result = normalizedBordaScoreTermCandidates(termCandidates);
    expect(result).toStrictEqual([
      {
        term: 'canada',
        candidate: 'Canada',
        score: 1,
      },
      {
        term: 'canada',
        candidate: 'CAN',
        score: 2 / 3,
      },
      {
        term: 'canada',
        candidate: 'Canadian',
        score: 1 / 3,
      },
    ]);
  });

  test('multiple terms multiple candidates', () => {
    const termCandidates = {
      canada: ['Canada', 'CAN', 'Canadian'],
      usa: ['United States', 'USA'],
    };
    const result = normalizedBordaScoreTermCandidates(termCandidates);
    expect(result).toStrictEqual([
      {
        term: 'canada',
        candidate: 'Canada',
        score: 1,
      },
      {
        term: 'canada',
        candidate: 'CAN',
        score: 2 / 3,
      },
      {
        term: 'canada',
        candidate: 'Canadian',
        score: 1 / 3,
      },
      {
        term: 'usa',
        candidate: 'United States',
        score: 1,
      },
      {
        term: 'usa',
        candidate: 'USA',
        score: 1 / 2,
      },
    ]);
  });

  test('ignores terms with no candidates', () => {
    const termCandidates = {
      canada: [],
      usa: ['United States'],
    };
    const result = normalizedBordaScoreTermCandidates(termCandidates);
    expect(result).toStrictEqual([
      {
        term: 'usa',
        candidate: 'United States',
        score: 1,
      },
    ]);
  });

  test('empty term candidates', () => {
    const result = normalizedBordaScoreTermCandidates({});
    expect(result).toStrictEqual([]);
  });
});

describe('aggregateTermCandidateScores', () => {
  test('pseudo-oracle', () => {
    const arbScoredTermCandidateOutputs = fc
      .array(arbTermCandidatesFixture)
      .map((outputs) => outputs.map(normalizedBordaScoreTermCandidates));
    fc.assert(
      fc.property(
        arbScoredTermCandidateOutputs,
        (scoredTermCandidateOutputs) => {
          const expected = {};
          for (let i = 0; i < scoredTermCandidateOutputs.length; i += 1) {
            for (let j = 0; j < scoredTermCandidateOutputs[i].length; j += 1) {
              const { term, candidate, score } =
                scoredTermCandidateOutputs[i][j];
              if (!Object.hasOwn(expected, term)) {
                Object.defineProperty(expected, term, {
                  value: {},
                  writable: true,
                  enumerable: true,
                  configurable: true,
                });
              }
              if (!Object.hasOwn(expected[term], candidate)) {
                Object.defineProperty(expected[term], candidate, {
                  value: 0,
                  writable: true,
                  enumerable: true,
                  configurable: true,
                });
              }
              expected[term][candidate] += score;
            }
          }
          const result = aggregateTermCandidateScores(
            scoredTermCandidateOutputs
          );
          expect(expected).toStrictEqual(result);
        }
      )
    );
  });

  test('sums scores for identical term-candidate pairs across outputs', () => {
    const scoredTermCandidateOutputs = [
      [
        { term: 'canada', candidate: 'Canada', score: 1 },
        { term: 'canada', candidate: 'CAN', score: 0.5 },
      ],
      [
        { term: 'canada', candidate: 'Canada', score: 0.75 },
        { term: 'canada', candidate: 'CAN', score: 1 },
      ],
    ];
    const result = aggregateTermCandidateScores(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        Canada: 1.75,
        CAN: 1.5,
      },
    });
  });

  test('keeps scores separate for different candidates', () => {
    const scoredTermCandidateOutputs = [
      [
        { term: 'canada', candidate: 'Canada', score: 1 },
        { term: 'canada', candidate: 'CAN', score: 0.5 },
      ],
    ];
    const result = aggregateTermCandidateScores(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
        CAN: 0.5,
      },
    });
  });

  test('keeps scores separate for different terms', () => {
    const scoredTermCandidateOutputs = [
      [
        { term: 'canada', candidate: 'North America', score: 1 },
        { term: 'usa', candidate: 'North America', score: 0.5 },
      ],
    ];
    const result = aggregateTermCandidateScores(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        'North America': 1,
      },
      usa: {
        'North America': 0.5,
      },
    });
  });

  test('handles terms appearing in only some outputs', () => {
    const scoredTermCandidateOutputs = [
      [{ term: 'canada', candidate: 'Canada', score: 1 }],
      [{ term: 'usa', candidate: 'United States', score: 1 }],
    ];
    const result = aggregateTermCandidateScores(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
      },
      usa: {
        'United States': 1,
      },
    });
  });

  test('returns an empty object for empty outputs', () => {
    const result = aggregateTermCandidateScores([]);
    expect(result).toStrictEqual({});
  });

  test('ignores empty individual outputs', () => {
    const scoredTermCandidateOutputs = [
      [],
      [{ term: 'canada', candidate: 'Canada', score: 1 }],
      [],
    ];
    const result = aggregateTermCandidateScores(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
      },
    });
  });
});

describe('rankAggregatedTermCandidateScores', () => {
  test('ranks candidates by descending score', () => {
    const aggregatedTermCandidateScores = {
      canada: {
        Canada: 2,
        CAN: 1,
        Canadian: 1.5,
      },
    };
    const result = rankAggregatedTermCandidateScores(
      aggregatedTermCandidateScores,
      3
    );
    expect(result).toStrictEqual({
      canada: ['Canada', 'Canadian', 'CAN'],
    });
  });

  test('ranks candidates independently for each term', () => {
    const aggregatedTermCandidateScores = {
      canada: {
        Canada: 2,
        CAN: 1,
      },
      usa: {
        USA: 1,
        'United States': 2,
      },
    };
    const result = rankAggregatedTermCandidateScores(
      aggregatedTermCandidateScores,
      2
    );
    expect(result).toStrictEqual({
      canada: ['Canada', 'CAN'],
      usa: ['United States', 'USA'],
    });
  });

  test('returns only the topN candidates per term', () => {
    const aggregatedTermCandidateScores = {
      canada: {
        Canada: 3,
        CAN: 2,
        Canadian: 1,
      },
    };
    const result = rankAggregatedTermCandidateScores(
      aggregatedTermCandidateScores,
      2
    );
    expect(result).toStrictEqual({
      canada: ['Canada', 'CAN'],
    });
  });

  test('breaks equal-score ties lexicographically before applying topN', () => {
    const aggregatedTermCandidateScores = {
      canada: {
        Canada: 2,
        Canadian: 1,
        CAN: 1,
      },
    };
    const result = rankAggregatedTermCandidateScores(
      aggregatedTermCandidateScores,
      2
    );
    expect(result).toStrictEqual({
      canada: ['Canada', 'CAN'],
    });
  });

  test('returns all candidates when fewer than topN are available', () => {
    const aggregatedTermCandidateScores = {
      canada: {
        Canada: 2,
        CAN: 1,
      },
    };
    const result = rankAggregatedTermCandidateScores(
      aggregatedTermCandidateScores,
      5
    );
    expect(result).toStrictEqual({
      canada: ['Canada', 'CAN'],
    });
  });

  test('returns empty candidate lists when topN is 0', () => {
    const aggregatedTermCandidateScores = {
      canada: {
        Canada: 2,
        CAN: 1,
      },
      usa: {
        'United States': 1,
      },
    };
    const result = rankAggregatedTermCandidateScores(
      aggregatedTermCandidateScores,
      0
    );
    expect(result).toStrictEqual({
      canada: [],
      usa: [],
    });
  });

  test('returns an empty object for empty aggregated scores', () => {
    const result = rankAggregatedTermCandidateScores({}, 3);
    expect(result).toStrictEqual({});
  });
});

describe('batchTerms', () => {
  test('splits terms into evenly sized batches', () => {
    const terms = ['a', 'b', 'c', 'd'];
    const result = batchTerms(terms, 2);
    expect(result).toStrictEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  test('allows the final batch to contain fewer terms', () => {
    const terms = ['a', 'b', 'c', 'd', 'e'];
    const result = batchTerms(terms, 2);
    expect(result).toStrictEqual([['a', 'b'], ['c', 'd'], ['e']]);
  });

  test('returns one batch when batchSize exceeds the number of terms', () => {
    const terms = ['a', 'b'];
    const result = batchTerms(terms, 5);
    expect(result).toStrictEqual([['a', 'b']]);
  });

  test('creates one batch per term when batchSize is 1', () => {
    const terms = ['a', 'b', 'c'];
    const result = batchTerms(terms, 1);
    expect(result).toStrictEqual([['a'], ['b'], ['c']]);
  });

  test('returns an empty array for empty terms', () => {
    const result = batchTerms([], 3);
    expect(result).toStrictEqual([]);
  });

  test.each([0, -1, 1.5])(
    'throws when batchSize is not a positive integer: %p',
    (batchSize) => {
      expect(() => batchTerms(['a', 'b'], batchSize)).toThrow(TypeError);
    }
  );
});

describe('generateTermCandidateSamplesByBatch', () => {
  const mockClient = {
    responses: {
      create: jest.fn(),
    },
  };
  const targetTerms = ['Glucose monitoring', 'Lipid profile', 'Blood test'];
  const fieldDescription =
    'Medical tests used to evaluate a patient’s health status.';

  afterEach(() => {
    jest.clearAllMocks();
  });

  // eslint-disable-next-line
  const mockLLMResponses = (responses) => {
    responses.forEach((response) => {
      mockClient.responses.create.mockResolvedValueOnce({
        output_text: JSON.stringify(response),
      });
    });
  };

  test('generates repeated samples for each batch', async () => {
    const batches = [['blood sugar check', 'cholesterol test'], ['BS check']];
    mockLLMResponses([
      {
        'blood sugar check': ['Glucose monitoring'],
        'cholesterol test': ['Lipid profile'],
      },
      {
        'blood sugar check': ['Blood test'],
        'cholesterol test': ['Lipid profile'],
      },
      {
        'BS check': ['Blood test'],
      },
      {
        'BS check': ['Glucose monitoring'],
      },
    ]);
    const result = await generateTermCandidateSamplesByBatch(
      batches,
      targetTerms,
      fieldDescription,
      mockClient,
      3,
      2,
      15
    );
    expect(result).toStrictEqual([
      {
        'blood sugar check': ['Glucose monitoring'],
        'cholesterol test': ['Lipid profile'],
      },
      {
        'blood sugar check': ['Blood test'],
        'cholesterol test': ['Lipid profile'],
      },
      {
        'BS check': ['Blood test'],
      },
      {
        'BS check': ['Glucose monitoring'],
      },
    ]);
    expect(mockClient.responses.create).toHaveBeenCalledTimes(4);
  });

  test('returns empty array when there are no batches', async () => {
    const result = await generateTermCandidateSamplesByBatch(
      [],
      targetTerms,
      fieldDescription,
      mockClient,
      3,
      2,
      15
    );
    expect(result).toStrictEqual([]);
    expect(mockClient.responses.create).not.toHaveBeenCalled();
  });

  test('throws if LLM client errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      generateTermCandidateSamplesByBatch(
        [['blood sugar check']],
        targetTerms,
        fieldDescription,
        mockClient,
        3,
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
        output_text: JSON.stringify({}),
      };
    });
    await generateTermCandidateSamplesByBatch(
      [['a'], ['b'], ['c']],
      targetTerms,
      fieldDescription,
      mockClient,
      3,
      3,
      2
    );
    expect(mockClient.responses.create).toHaveBeenCalledTimes(9);
    expect(maxActiveCalls).toBe(2);
  });
});

describe('llmMap', () => {
  const mockClient = {
    responses: {
      create: jest.fn(),
    },
  };

  const mappingRequest = {
    fieldName: 'Medical Test Names',
    fieldDescription:
      'Medical tests used to evaluate a patient’s health status.',
    inputTerms: ['blood sugar check', 'cholesterol test', 'BS check'],
    targetTerms: ['Glucose monitoring', 'Lipid profile', 'Blood test'],
  };

  afterEach(() => {
    jest.clearAllMocks();
  });

  // eslint-disable-next-line
  const mockLLMResponses = (responses) => {
    responses.forEach((response) => {
      mockClient.responses.create.mockResolvedValueOnce({
        output_text: JSON.stringify(response),
      });
    });
  };

  test('returns ranked candidates aggregated across LLM samples', async () => {
    mockLLMResponses([
      {
        'blood sugar check': ['Glucose monitoring', 'Blood test'],
        'cholesterol test': ['Lipid profile'],
        'BS check': ['Blood test'],
      },
      {
        'blood sugar check': ['Blood test', 'Glucose monitoring'],
        'cholesterol test': ['Lipid profile'],
        'BS check': ['Glucose monitoring'],
      },
    ]);
    const result = await llmMap(mappingRequest, mockClient, 3, 50, 2, 15);
    expect(result).toStrictEqual({
      'blood sugar check': ['Blood test', 'Glucose monitoring'],
      'cholesterol test': ['Lipid profile'],
      'BS check': ['Blood test', 'Glucose monitoring'],
    });
    expect(mockClient.responses.create).toHaveBeenCalledTimes(2);
  });

  test('returns empty result for empty input terms', async () => {
    const result = await llmMap(
      {
        ...mappingRequest,
        inputTerms: [],
      },
      mockClient
    );
    expect(result).toStrictEqual({});
    expect(mockClient.responses.create).not.toHaveBeenCalled();
  });

  test('respects topN when ranking candidates across samples', async () => {
    mockLLMResponses([
      {
        'blood sugar check': ['Glucose monitoring'],
        'cholesterol test': ['Lipid profile'],
        'BS check': ['Blood test'],
      },
      {
        'blood sugar check': ['Blood test'],
        'cholesterol test': ['Blood test'],
        'BS check': ['Glucose monitoring'],
      },
    ]);
    const result = await llmMap(mappingRequest, mockClient, 1, 50, 2, 15);
    Object.values(result).forEach((candidates) => {
      expect(candidates).toHaveLength(1);
    });
  });

  test('throws if LLM client errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      llmMap(mappingRequest, mockClient, 3, 50, 1, 15)
    ).rejects.toThrow('LLM down');
  });
});
