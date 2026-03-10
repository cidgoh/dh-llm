import { jest } from '@jest/globals';
import llmMap, {
  callLLM,
  llmOutputSchema,
  zeroShotPrompt,
} from '../../../src/mappings/mappingTerms/llmMapping';
import { simpleMappingTerms } from '../../fixtures/sharedFixtures';
import MappingTermsResultsSchema from '../../../src/schemas/mappingTermsResultsSchema.zod';

describe('zeroShotPrompt', () => {
  test('returns a string containing input terms and vocabulary terms', () => {
    const inputs = ['blood sugar check', 'cholesterol test'];
    const vocab = ['Glucose monitoring', 'Lipid profile', 'Blood test'];
    const prompt = zeroShotPrompt(inputs, vocab);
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
    const prompt = zeroShotPrompt(inputs, vocab, 5);
    expect(prompt).toContain('up to 5 results');
    expect(prompt).toMatchSnapshot();
  });

  test('empty arrays still generate a valid string', () => {
    const prompt = zeroShotPrompt([], [], 2);
    expect(typeof prompt).toBe('string');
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

describe('callLLM', () => {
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
    const result = await callLLM(prompt, topN, mockClient);
    expect(result).toEqual({
      'blood sugar check': ['Glucose monitoring', 'Blood test'],
      'cholesterol test': ['Lipid profile'],
    });
  });

  test('throws if LLM client errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(callLLM(prompt, topN, mockClient)).rejects.toThrow('LLM down');
  });

  // llmOutputSchema validates that in llmMap
  test('passes outputs even if they violate topN constraints', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        'blood sugar check': ['A', 'B', 'C', 'D'],
        'cholesterol test': ['Lipid profile'],
      }),
    });
    const result = await callLLM(prompt, topN, mockClient);
    expect(result).toEqual({
      'blood sugar check': ['A', 'B', 'C', 'D'],
      'cholesterol test': ['Lipid profile'],
    });
  });

  test('handles empty input gracefully', async () => {
    mockClient.responses.create.mockResolvedValue({ output_text: '{}' });
    const result = await callLLM('', topN, mockClient);
    expect(result).toEqual({});
  });

  test('passes arrays shorter than topN', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_text: JSON.stringify({
        'blood sugar check': ['Glucose monitoring'],
        'cholesterol test': [],
      }),
    });
    const result = await callLLM(prompt, topN, mockClient);
    expect(result).toEqual({
      'blood sugar check': ['Glucose monitoring'],
      'cholesterol test': [],
    });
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
  const topN = 2;

  afterEach(() => {
    jest.clearAllMocks();
  });

  // This REUSED test must be placed here, cannot be placed at the bottom
  // Otherwise the coverage will dip below 80.

  test('no topN - returns correct results for valid LLM response', async () => {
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
      mockClient
      // topN // topN NOT CALLED, go to branch with given default topN value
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
      mockClient,
      topN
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
      mockClient,
      topN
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
      mockClient,
      topN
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
      mockClient,
      topN
    );
    const allResults = result.flatMap((r) => r.results);
    allResults.forEach((res) => {
      expect(res.transformed).toBe(false);
    });
  });

  test('throws if LLM client errors', async () => {
    mockClient.responses.create.mockRejectedValue(new Error('LLM down'));
    await expect(
      llmMap(someMappingTerms, slotPermissibleVals, mockClient, topN)
    ).rejects.toThrow('LLM down');
  });
});
