import { jest } from '@jest/globals';
import { ZodError } from 'zod';
import llmMap, {
  combineTermCandidatesOutputs,
  zeroShotLlmMapOpenAICall,
  llmOutputSchema,
  zeroShotLlmMapPrompt,
  zeroShotMappingCandidatesWithLLM,
} from '../../../src/mappings/mappingTerms/llmMapping';
import { simpleMappingTerms } from '../../fixtures/sharedFixtures';
import MappingTermsResultsSchema from '../../../src/schemas/mappingTermsResultsSchema.zod';

describe('zeroShotLlmMapPrompt', () => {
  test('returns string with input terms, slot desc/permissible vals', () => {
    const inputs = ['blood sugar check', 'cholesterol test'];
    const vocab = ['Glucose monitoring', 'Lipid profile', 'Blood test'];
    const slotDescription =
      'Medical tests used to evaluate a patient’s health status.';
    const prompt = zeroShotLlmMapPrompt(inputs, vocab, slotDescription);
    expect(prompt).toContain(slotDescription);
    expect(typeof prompt).toBe('string');
    inputs.forEach((term) => {
      expect(prompt).toContain(term);
    });
    vocab.forEach((term) => {
      expect(prompt).toContain(term);
    });
    expect(prompt).toContain('up to 3 results');
    expect(prompt).toMatchSnapshot();
  });

  test('topN parameter is reflected correctly', () => {
    const inputs = ['x'];
    const vocab = ['y'];
    const slotDescription = 'z';
    const prompt = zeroShotLlmMapPrompt(inputs, vocab, slotDescription, 5);
    expect(prompt).toContain('up to 5 results');
    expect(prompt).toMatchSnapshot();
  });

  test('empty arrays and slot desc still generate a valid string', () => {
    const prompt = zeroShotLlmMapPrompt([], [], '', 2);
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

describe('llmOutputSchema', () => {
  const inputTerms = ['blood sugar check', 'cholesterol test'];
  const topN = 3;
  const schema = llmOutputSchema(inputTerms, topN);

  test('valid mapping passes', () => {
    const validData = {
      'blood sugar check': ['Glucose monitoring', 'Blood test'],
      'cholesterol test': ['Lipid profile'],
    };
    expect(() => schema.parse(validData)).not.toThrow();
  });

  test('array longer than topN fails', () => {
    const invalidData = {
      'blood sugar check': ['A', 'B', 'C', 'D'],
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
});

describe('zeroShotLlmMapOpenAICall', () => {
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

  test('returns output_text as-is from the LLM client', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        'blood sugar check': ['Glucose monitoring', 'Blood test'],
        'cholesterol test': ['Lipid profile'],
      }),
    });
    const result = await zeroShotLlmMapOpenAICall(prompt, mockClient, topN);
    expect(result).toEqual({
      'blood sugar check': ['Glucose monitoring', 'Blood test'],
      'cholesterol test': ['Lipid profile'],
    });
  });

  test('throws if LLM client errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      zeroShotLlmMapOpenAICall(prompt, mockClient, topN)
    ).rejects.toThrow('LLM down');
  });

  test('throws if output_text is invalid JSON', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: 'not-json',
    });

    await expect(
      zeroShotLlmMapOpenAICall(prompt, mockClient, topN)
    ).rejects.toThrow();
  });

  test('rejects invalid schema output from LLM (zod integration)', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        // larger than topN
        'blood sugar check': ['A', 'B', 'C', 'D'],
        'cholesterol test': ['Lipid profile'],
      }),
    });
    await expect(
      zeroShotLlmMapOpenAICall(prompt, mockClient, topN)
    ).rejects.toThrow(ZodError);
  });

  test('handles empty input gracefully', async () => {
    mockClient.responses.create.mockResolvedValue({ output_text: '{}' });
    const result = await zeroShotLlmMapOpenAICall('', mockClient, topN);
    expect(result).toEqual({});
  });

  test('passes arrays shorter than topN', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        'blood sugar check': ['Glucose monitoring'],
        'cholesterol test': [],
      }),
    });
    const result = await zeroShotLlmMapOpenAICall(prompt, mockClient, topN);
    expect(result).toEqual({
      'blood sugar check': ['Glucose monitoring'],
      'cholesterol test': [],
    });
  });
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
});

describe('llmMap', () => {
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

  test('handles per-term errors gracefully', async () => {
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
    const bloodSugar = allResults.find((r) => r.input === 'blood sugar check');
    expect(bloodSugar.output).toEqual(['blood sugar check']);
    expect(bloodSugar.transformed).toBe(false);
    const bsCheck = allResults.find((r) => r.input === 'BS check');
    expect(bsCheck.output).toEqual(['BS check']);
    expect(bsCheck.transformed).toBe(false);
    const cholesterol = allResults.find((r) => r.input === 'cholesterol test');
    expect(cholesterol.output).toEqual(['Lipid profile']);
    expect(cholesterol.transformed).toBe(true);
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

  test('throws if LLM client errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      llmMap(someMappingTerms, slotPermissibleVals, slotDescription, mockClient)
    ).rejects.toThrow('LLM down');
  });

  test('specified topN is successfully passed', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        'blood sugar check': ['Glucose monitoring', 'Blood glucose test'],
        'cholesterol test': ['Lipid profile', 'Lipid panel'],
        'BS check': ['Blood test', 'Hematological analysis'],
      }),
    });
    const result = await llmMap(
      someMappingTerms,
      slotPermissibleVals,
      slotDescription,
      mockClient,
      1 // specify topN = 1
    );

    // Make sure there are only topN = 1 results
    const allResults = result.flatMap((group) => group.results);

    allResults.forEach((res) => {
      expect(res.output).toHaveLength(1);
    });

    // Double check the results
    expect(allResults).toContainEqual(
      expect.objectContaining(
        {
          input: 'blood sugar check',
          output: ['Glucose monitoring'],
        },
        {
          input: 'cholesterol test',
          output: ['Lipid profile'],
        },
        {
          input: 'BS check',
          output: ['Blood test'],
        }
      )
    );
  });
});
