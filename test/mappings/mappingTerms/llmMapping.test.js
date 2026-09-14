import { jest } from '@jest/globals';
import { ZodError } from 'zod';
import fc from 'fast-check';
import llmMap, {
  aggregateTermCandidateScores,
  batchTerms,
  combineTermCandidatesOutputs,
  normalizedBordaScoreTermCandidates,
  parseZeroShotCandidateMapOutput,
  rankAggregatedTermCandidateScores,
  zeroShotCandidateMapResponsesAPICall,
  zeroShotCandidateMapPrompt,
  zeroShotMappingCandidatesWithLLM,
} from '../../../src/mappings/mappingTerms/llmMapping.js';
import {
  arbTermCandidatesFixture,
  simpleMappingTerms,
} from '../../fixtures/sharedFixtures.js';
import MappingTermsResultsSchema from '../../../src/schemas/mappingTermsResultsSchema.zod.js';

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

describe('combineTermCandidatesOutputs', () => {
  test('combine multiple outputs for same key-candidate combinations', () => {
    const input = [{ apple: ['apple'] }, { apple: ['apple'] }];
    const result = combineTermCandidatesOutputs(input, 99);
    expect(result).toEqual({ apple: ['apple'] });
  });

  test('keeps separate candidates independent under same key', () => {
    const input = [{ apple: ['apple'] }, { apple: ['grape'] }];
    const result = combineTermCandidatesOutputs(input, 99);
    expect(result).toEqual({ apple: ['apple', 'grape'] });
  });

  test('keeps separate keys isolated', () => {
    const input = [{ apple: ['banana'] }, { banana: ['banana'] }];
    const result = combineTermCandidatesOutputs(input, 99);
    expect(result).toEqual({ apple: ['banana'], banana: ['banana'] });
  });

  test('handles single entry correctly', () => {
    const input = [{ apple: ['melon'] }];
    const result = combineTermCandidatesOutputs(input, 99);
    expect(result).toEqual({ apple: ['melon'] });
  });

  test('handles empty input gracefully', () => {
    const result = combineTermCandidatesOutputs([]);
    expect(result).toEqual({});
  });

  test('respects normalized borda rank scores', () => {
    const input = [
      { apple: ['banana', 'orange', 'kiwi'] },
      { apple: ['orange', 'mango'] },
    ];
    const result = combineTermCandidatesOutputs(input, 99);
    expect(result).toEqual({
      apple: ['orange', 'banana', 'mango', 'kiwi'],
    });
  });

  test('respects topN parameter', () => {
    const input = [{ apple: ['apple'] }, { apple: ['banana'] }];
    const result = combineTermCandidatesOutputs(input, 1);
    expect(result).toEqual({ apple: ['apple'] });
  });
});

describe('zeroShotMappingCandidatesWithLLM', () => {
  const mockClient = {
    responses: {
      create: jest.fn(),
    },
  };

  const someMappingTerms = { ...simpleMappingTerms };
  Object.keys(someMappingTerms).forEach((key) => {
    someMappingTerms[key] = [];
  });
  someMappingTerms.terms.canonical = ['blood sugar check', 'cholesterol test'];
  someMappingTerms.terms.synonyms = ['BS check'];

  const slotPermissibleVals = [
    'Glucose monitoring',
    'Lipid profile',
    'Blood test',
  ];

  const slotDescription =
    'Medical tests used to evaluate a patient’s health status.';

  afterEach(() => {
    jest.clearAllMocks();
  });

  // eslint-disable-next-line
  const mockLLMResponses = (responses) => {
    responses.forEach((r) => {
      mockClient.responses.create.mockResolvedValueOnce({
        output_text: JSON.stringify(r),
      });
    });
  };

  test('combines multiple batches/samples correctly', async () => {
    mockLLMResponses([
      {
        'blood sugar check': ['Glucose monitoring', 'Blood test'],
        'cholesterol test': ['Lipid profile'],
      },
      {
        'blood sugar check': ['Blood test', 'Glucose monitoring'],
        'cholesterol test': ['Lipid profile'],
      },
      {
        'BS check': ['Blood test'],
      },
      {
        'BS check': ['Glucose monitoring', 'Blood test'],
      },
    ]);
    const result = await zeroShotMappingCandidatesWithLLM(
      someMappingTerms,
      slotPermissibleVals,
      slotDescription,
      mockClient,
      99,
      2,
      2
    );
    expect(result).toEqual({
      'blood sugar check': ['Glucose monitoring', 'Blood test'],
      'cholesterol test': ['Lipid profile'],
      'BS check': ['Blood test', 'Glucose monitoring'],
    });
    expect(mockClient.responses.create).toHaveBeenCalledTimes(4);
  });

  test('calls LLM correct number of times (batches × samples)', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({}),
    });
    await zeroShotMappingCandidatesWithLLM(
      someMappingTerms,
      slotPermissibleVals,
      slotDescription,
      mockClient,
      99,
      2,
      3
    );
    expect(mockClient.responses.create).toHaveBeenCalledTimes(6);
  });

  test('splits batches correctly with no off-by-one bugs', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({}),
    });
    await zeroShotMappingCandidatesWithLLM(
      someMappingTerms,
      slotPermissibleVals,
      slotDescription,
      mockClient,
      99,
      2,
      1
    );
    const firstCall = JSON.stringify(
      mockClient.responses.create.mock.calls[0][0]
    );
    const secondCall = JSON.stringify(
      mockClient.responses.create.mock.calls[1][0]
    );
    expect(firstCall).toContain('blood sugar check');
    expect(firstCall).toContain('cholesterol test');
    expect(secondCall).toContain('BS check');
  });

  test('respects topN when aggregating candidates across samples', async () => {
    mockLLMResponses([
      {
        'blood sugar check': ['Glucose monitoring', 'Blood test'],
        'cholesterol test': ['Lipid profile'],
      },
      {
        'blood sugar check': ['Lipid profile', 'Blood test'],
        'cholesterol test': ['Lipid profile'],
      },
    ]);
    const result = await zeroShotMappingCandidatesWithLLM(
      someMappingTerms,
      slotPermissibleVals,
      slotDescription,
      mockClient,
      2,
      1,
      2
    );
    expect(result['blood sugar check']).toHaveLength(2);
    expect(result['blood sugar check']).toEqual([
      'Glucose monitoring',
      'Blood test',
    ]);
  });

  test('returns empty object for empty input terms', async () => {
    const emptyMappingTerms = {
      ...someMappingTerms,
      terms: {
        canonical: [],
        synonyms: [],
      },
    };
    const result = await zeroShotMappingCandidatesWithLLM(
      emptyMappingTerms,
      slotPermissibleVals,
      slotDescription,
      mockClient,
      99
    );
    expect(result).toEqual({});
    expect(mockClient.responses.create).not.toHaveBeenCalled();
  });

  test('throws if LLM client errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      zeroShotMappingCandidatesWithLLM(
        someMappingTerms,
        slotPermissibleVals,
        slotDescription,
        mockClient,
        99
      )
    ).rejects.toThrow('LLM down');
  });

  test('fails when any LLM output is malformed', async () => {
    mockClient.responses.create
      .mockResolvedValueOnce({
        output_text: JSON.stringify({
          'blood sugar check': ['Glucose monitoring'],
          'cholesterol test': ['Lipid profile'],
        }),
      })
      .mockResolvedValueOnce({
        output_text: 'not-json',
      });
    await expect(
      zeroShotMappingCandidatesWithLLM(
        someMappingTerms,
        slotPermissibleVals,
        slotDescription,
        mockClient,
        99,
        2,
        1
      )
    ).rejects.toThrow();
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
    await zeroShotMappingCandidatesWithLLM(
      someMappingTerms,
      slotPermissibleVals,
      slotDescription,
      mockClient,
      99,
      1,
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
  const someMappingTerms = { ...simpleMappingTerms };
  Object.keys(someMappingTerms.terms).forEach((key) => {
    someMappingTerms[key] = [];
  });
  someMappingTerms.terms.canonical = ['blood sugar check', 'cholesterol test'];
  someMappingTerms.terms.synonyms = ['BS check'];
  const slotPermissibleVals = [
    'Glucose monitoring',
    'Lipid profile',
    'Blood test',
  ];
  const slotDescription =
    'Medical tests used to evaluate a patient’s health status.';

  afterEach(() => {
    jest.clearAllMocks();
  });

  test('returns correct results for valid LLM response', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        'blood sugar check': ['Glucose monitoring', 'Blood test'],
        'cholesterol test': ['Lipid profile'],
        'BS check': ['Blood test'],
      }),
    });
    const result = await llmMap(
      someMappingTerms,
      slotPermissibleVals,
      slotDescription,
      mockClient
    );
    expect(() => MappingTermsResultsSchema.parse(result)).not.toThrow();
    expect(result).toHaveLength(Object.keys(someMappingTerms.terms).length);
    const { results: canonicalResults } = result.find(
      (r) => r.category === 'canonical'
    );
    expect(canonicalResults).toEqual([
      {
        input: 'blood sugar check',
        output: ['Glucose monitoring', 'Blood test'],
        transformed: true,
      },
      {
        input: 'cholesterol test',
        output: ['Lipid profile'],
        transformed: true,
      },
    ]);
    const { results: synonymsResults } = result.find(
      (r) => r.category === 'synonyms'
    );
    expect(synonymsResults).toEqual([
      { input: 'BS check', output: ['Blood test'], transformed: true },
    ]);
  });

  test('falls back to input term if LLM returns empty array', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        'blood sugar check': [],
        'cholesterol test': [],
        'BS check': [],
      }),
    });
    const result = await llmMap(
      someMappingTerms,
      slotPermissibleVals,
      slotDescription,
      mockClient
    );
    const allResults = result.flatMap((r) => r.results);
    allResults.forEach((res) => {
      expect(res.output).toEqual([res.input]);
      expect(res.transformed).toBe(false);
    });
  });

  test('falls back to input terms if LLM output is malformed', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        'blood sugar check': 'not-an-array',
        'cholesterol test': ['Lipid profile'],
        'BS check': null,
      }),
    });
    const result = await llmMap(
      someMappingTerms,
      slotPermissibleVals,
      slotDescription,
      mockClient
    );
    const allResults = result.flatMap((r) => r.results);
    allResults.forEach((res) => {
      expect(res.output).toEqual([res.input]);
      expect(res.transformed).toBe(false);
    });
  });

  test('transformed is false when top match equals input term', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        'blood sugar check': ['blood sugar check'],
        'cholesterol test': ['cholesterol test'],
        'BS check': ['BS check'],
      }),
    });
    const result = await llmMap(
      someMappingTerms,
      slotPermissibleVals,
      slotDescription,
      mockClient
    );
    const allResults = result.flatMap((r) => r.results);
    allResults.forEach((res) => {
      expect(res.transformed).toBe(false);
    });
  });

  test('falls back to input terms if LLM client errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    const result = await llmMap(
      someMappingTerms,
      slotPermissibleVals,
      slotDescription,
      mockClient
    );
    const allResults = result.flatMap((r) => r.results);
    allResults.forEach((res) => {
      expect(res.output).toEqual([res.input]);
      expect(res.transformed).toBe(false);
    });
  });

  test('specified topN is successfully passed', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        'blood sugar check': ['Glucose monitoring'],
        'cholesterol test': ['Lipid profile'],
        'BS check': ['Blood test'],
      }),
    });
    const result = await llmMap(
      someMappingTerms,
      slotPermissibleVals,
      slotDescription,
      mockClient,
      1
    );
    const allResults = result.flatMap((group) => group.results);
    allResults.forEach((res) => {
      expect(res.output).toHaveLength(1);
    });
  });
});
