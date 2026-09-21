import { jest } from '@jest/globals';
import { ZodError } from 'zod';
import llmMap, {
  generateTermCandidateOutputsByBatch,
  parseZeroShotCandidateMapOutput,
  zeroShotCandidateMapResponsesAPICall,
  zeroShotCandidateMapPrompt,
} from '../../../src/mappings/mappingTerms/llmMapping.js';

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

describe('generateTermCandidateOutputsByBatch', () => {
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
    const result = await generateTermCandidateOutputsByBatch(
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
    const result = await generateTermCandidateOutputsByBatch(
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
      generateTermCandidateOutputsByBatch(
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
    await generateTermCandidateOutputsByBatch(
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
    const result = await llmMap(mappingRequest, mockClient, {
      topN: 3,
      batchSize: 50,
      samplesPerBatch: 2,
      concurrency: 15,
    });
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
    const result = await llmMap(mappingRequest, mockClient, {
      topN: 1,
      batchSize: 50,
      samplesPerBatch: 2,
      concurrency: 15,
    });
    Object.values(result).forEach((candidates) => {
      expect(candidates).toHaveLength(1);
    });
  });

  test('throws if LLM client errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      llmMap(mappingRequest, mockClient, {
        topN: 3,
        batchSize: 50,
        samplesPerBatch: 1,
        concurrency: 15,
      })
    ).rejects.toThrow('LLM down');
  });
});
