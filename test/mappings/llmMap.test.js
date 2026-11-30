import { jest } from '@jest/globals';
import { ZodError } from 'zod';
import llmMap, {
  generateTermCandidates,
  generateTermCandidateOutputsByBatch,
  parseZeroShotCandidateMapOutput,
  zeroShotCandidateMapChatCompletionsAPICall,
  zeroShotCandidateMapPrompt,
} from '../../src/mappings/llmMap.js';

const mockChatCompletionsModel = 'test-chat-model';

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

describe('zeroShotCandidateMapChatCompletionsAPICall', () => {
  const mockClient = {
    chat: {
      completions: {
        create: jest.fn(),
      },
    },
  };
  const prompt = 'some prompt';

  afterEach(() => {
    jest.clearAllMocks();
  });

  test('calls Chat Completions API with expected request', async () => {
    mockClient.chat.completions.create.mockResolvedValue({
      choices: [{ message: { content: '{}' } }],
    });
    await zeroShotCandidateMapChatCompletionsAPICall(
      prompt,
      mockClient,
      mockChatCompletionsModel
    );
    expect(mockClient.chat.completions.create).toHaveBeenCalledWith({
      model: mockChatCompletionsModel,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
    });
  });

  test('returns output_text as-is from the LLM client', async () => {
    const outputText = JSON.stringify({
      'blood sugar check': ['Glucose monitoring', 'Blood test'],
      'cholesterol test': ['Lipid profile'],
    });
    mockClient.chat.completions.create.mockResolvedValue({
      choices: [{ message: { content: outputText } }],
    });
    const result = await zeroShotCandidateMapChatCompletionsAPICall(
      prompt,
      mockClient,
      mockChatCompletionsModel
    );
    expect(result).toStrictEqual(outputText);
  });

  test('propagates LLM client errors', async () => {
    mockClient.chat.completions.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      zeroShotCandidateMapChatCompletionsAPICall(
        prompt,
        mockClient,
        mockChatCompletionsModel
      )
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

describe('generateTermCandidates', () => {
  const mockClient = {
    chat: {
      completions: {
        create: jest.fn(),
      },
    },
  };

  const prompt = 'Map the following terms to candidates.';
  const termCandidates = {
    canada: ['Canada', 'CAN'],
    usa: ['United States'],
  };

  // eslint-disable-next-line jsdoc/require-jsdoc
  const mockResponse = (content) => ({
    choices: [{ message: { content } }],
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  test('returns parsed term candidates', async () => {
    mockClient.chat.completions.create.mockResolvedValueOnce(
      mockResponse(JSON.stringify(termCandidates))
    );
    const result = await generateTermCandidates(
      prompt,
      mockClient,
      mockChatCompletionsModel,
      3,
      3
    );
    expect(result).toStrictEqual(termCandidates);
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(1);
  });

  test('returns parsed term candidates from Markdown-fenced JSON', async () => {
    mockClient.chat.completions.create.mockResolvedValueOnce(
      mockResponse(`\`\`\`json\n${JSON.stringify(termCandidates)}\n\`\`\``)
    );
    const result = await generateTermCandidates(
      prompt,
      mockClient,
      mockChatCompletionsModel,
      3,
      3
    );
    expect(result).toStrictEqual(termCandidates);
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(1);
  });

  test('retries after invalid LLM output', async () => {
    mockClient.chat.completions.create
      .mockResolvedValueOnce(mockResponse(JSON.stringify({ canada: 'Canada' })))
      .mockResolvedValueOnce(mockResponse(JSON.stringify(termCandidates)));
    const result = await generateTermCandidates(
      prompt,
      mockClient,
      mockChatCompletionsModel,
      3,
      3
    );
    expect(result).toStrictEqual(termCandidates);
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(2);
  });

  test('throws if no valid LLM output is obtained', async () => {
    mockClient.chat.completions.create.mockResolvedValue(
      mockResponse(JSON.stringify({ canada: 'Canada' }))
    );
    await expect(
      generateTermCandidates(prompt, mockClient, mockChatCompletionsModel, 3, 3)
    ).rejects.toBeInstanceOf(ZodError);
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(3);
  });
});

describe('generateTermCandidateOutputsByBatch', () => {
  const mockClient = {
    chat: {
      completions: {
        create: jest.fn(),
      },
    },
  };
  const targetTerms = ['Glucose monitoring', 'Lipid profile', 'Blood test'];
  const fieldDescription =
    'Medical tests used to evaluate a patient’s health status.';

  afterEach(() => {
    jest.clearAllMocks();
  });

  // eslint-disable-next-line jsdoc/require-jsdoc
  const mockLlmResponses = (responses) => {
    responses.forEach((response) => {
      mockClient.chat.completions.create.mockResolvedValueOnce({
        choices: [{ message: { content: JSON.stringify(response) } }],
      });
    });
  };

  test('generates repeated samples for each batch', async () => {
    const batches = [['blood sugar check', 'cholesterol test'], ['BS check']];
    const responses = [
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
    ];
    mockLlmResponses(responses);
    const result = await generateTermCandidateOutputsByBatch(
      batches,
      targetTerms,
      fieldDescription,
      mockClient,
      mockChatCompletionsModel,
      3,
      2,
      15,
      3
    );
    expect(result).toStrictEqual(responses);
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(4);
  });

  test('returns empty array when there are no batches', async () => {
    const result = await generateTermCandidateOutputsByBatch(
      [],
      targetTerms,
      fieldDescription,
      mockClient,
      mockChatCompletionsModel,
      3,
      2,
      15,
      3
    );
    expect(result).toStrictEqual([]);
    expect(mockClient.chat.completions.create).not.toHaveBeenCalled();
  });

  test('propagates LLM errors after exhausting attempts', async () => {
    mockClient.chat.completions.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      generateTermCandidateOutputsByBatch(
        [['blood sugar check']],
        targetTerms,
        fieldDescription,
        mockClient,
        mockChatCompletionsModel,
        3,
        1,
        15,
        3
      )
    ).rejects.toThrow('LLM down');
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(3);
  });
});

describe('llmMap', () => {
  const mockClient = {
    chat: {
      completions: {
        create: jest.fn(),
      },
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
  const mockLlmResponses = (responses) => {
    responses.forEach((response) => {
      mockClient.chat.completions.create.mockResolvedValueOnce({
        choices: [{ message: { content: JSON.stringify(response) } }],
      });
    });
  };

  test('returns ranked candidates aggregated across LLM samples', async () => {
    mockLlmResponses([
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
    const result = await llmMap(
      mappingRequest,
      mockClient,
      mockChatCompletionsModel,
      {
        topN: 3,
        batchSize: 50,
        samplesPerBatch: 2,
        concurrency: 15,
      }
    );
    expect(result).toStrictEqual({
      'blood sugar check': ['Blood test', 'Glucose monitoring'],
      'cholesterol test': ['Lipid profile'],
      'BS check': ['Blood test', 'Glucose monitoring'],
    });
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(2);
  });

  test('returns empty result for empty input terms', async () => {
    const result = await llmMap(
      {
        ...mappingRequest,
        inputTerms: [],
      },
      mockClient,
      mockChatCompletionsModel
    );
    expect(result).toStrictEqual({});
    expect(mockClient.chat.completions.create).not.toHaveBeenCalled();
  });

  test('respects topN when ranking candidates across samples', async () => {
    mockLlmResponses([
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
    const result = await llmMap(
      mappingRequest,
      mockClient,
      mockChatCompletionsModel,
      {
        topN: 1,
        batchSize: 50,
        samplesPerBatch: 2,
        concurrency: 15,
      }
    );
    Object.values(result).forEach((candidates) => {
      expect(candidates).toHaveLength(1);
    });
  });

  test('throws if LLM client errors', async () => {
    mockClient.chat.completions.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      llmMap(mappingRequest, mockClient, mockChatCompletionsModel, {
        topN: 3,
        batchSize: 50,
        samplesPerBatch: 1,
        concurrency: 15,
      })
    ).rejects.toThrow('LLM down');
  });

  test('uses the specified chat model for all requests', async () => {
    mockLlmResponses([
      {
        'blood sugar check': ['Glucose monitoring'],
        'cholesterol test': ['Lipid profile'],
        'BS check': ['Blood test'],
      },
      {
        'blood sugar check': ['Glucose monitoring'],
        'cholesterol test': ['Lipid profile'],
        'BS check': ['Blood test'],
      },
    ]);
    await llmMap(mappingRequest, mockClient, mockChatCompletionsModel, {
      samplesPerBatch: 2,
    });
    expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(2);
    mockClient.chat.completions.create.mock.calls.forEach(([request]) => {
      expect(request.model).toBe(mockChatCompletionsModel);
    });
  });

  test('preserves input terms with no candidates', async () => {
    mockLlmResponses([
      {
        'blood sugar check': ['Glucose monitoring'],
        'cholesterol test': [],
        'BS check': ['Blood test'],
      },
      {
        'blood sugar check': ['Glucose monitoring'],
        'cholesterol test': [],
        'BS check': ['Blood test'],
      },
    ]);
    const result = await llmMap(
      mappingRequest,
      mockClient,
      mockChatCompletionsModel,
      {
        samplesPerBatch: 2,
      }
    );
    expect(result).toStrictEqual({
      'blood sugar check': ['Glucose monitoring'],
      'cholesterol test': [],
      'BS check': ['Blood test'],
    });
  });

  test('preserves input terms when all have no candidates', async () => {
    mockLlmResponses([
      {
        'blood sugar check': [],
        'cholesterol test': [],
        'BS check': [],
      },
    ]);
    const result = await llmMap(
      mappingRequest,
      mockClient,
      mockChatCompletionsModel,
      {
        samplesPerBatch: 1,
      }
    );
    expect(result).toStrictEqual({
      'blood sugar check': [],
      'cholesterol test': [],
      'BS check': [],
    });
  });

  test('includes input terms omitted by the LLM', async () => {
    mockLlmResponses([
      {
        'blood sugar check': ['Glucose monitoring'],
      },
    ]);
    const result = await llmMap(
      mappingRequest,
      mockClient,
      mockChatCompletionsModel,
      {
        samplesPerBatch: 1,
      }
    );
    expect(result).toStrictEqual({
      'blood sugar check': ['Glucose monitoring'],
      'cholesterol test': [],
      'BS check': [],
    });
  });

  test('excludes unexpected input terms returned by the LLM', async () => {
    mockLlmResponses([
      {
        'blood sugar check': ['Glucose monitoring'],
        'cholesterol test': ['Lipid profile'],
        'BS check': ['Blood test'],
        'unexpected term': ['Blood test'],
      },
    ]);
    const result = await llmMap(
      mappingRequest,
      mockClient,
      mockChatCompletionsModel,
      {
        samplesPerBatch: 1,
      }
    );
    expect(result).toStrictEqual({
      'blood sugar check': ['Glucose monitoring'],
      'cholesterol test': ['Lipid profile'],
      'BS check': ['Blood test'],
    });
  });
});
