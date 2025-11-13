import { jest } from '@jest/globals';
import llmMap, {
  callLLM,
  llmOutputSchema,
  zeroShotPrompt,
} from '../../../src/mappings/mappingTerms/llmMapping';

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
    expect(prompt).toContain('list of exactly 3 terms');
    expect(prompt).toMatchSnapshot();
  });

  test('topN parameter is reflected correctly', () => {
    const inputs = ['x'];
    const vocab = ['y'];
    const prompt = zeroShotPrompt(inputs, vocab, 5);
    expect(prompt).toContain('list of exactly 5 terms');
    expect(prompt).toMatchSnapshot();
  });

  test('empty arrays still generate a valid string', () => {
    const prompt = zeroShotPrompt([], [], 2);
    expect(typeof prompt).toBe('string');
    expect(prompt).toContain('Input strings:');
    expect(prompt).toContain('Target vocabulary:');
    expect(prompt).toContain('list of exactly 2 terms');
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

  test('returns output_parsed as-is from the LLM client', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_parsed: {
        'blood sugar check': ['Glucose monitoring', 'Blood test'],
        'cholesterol test': ['Lipid profile'],
      },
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
      output_parsed: {
        'blood sugar check': ['A', 'B', 'C', 'D'],
        'cholesterol test': ['Lipid profile'],
      },
    });
    const result = await callLLM(prompt, topN, mockClient);
    expect(result).toEqual({
      'blood sugar check': ['A', 'B', 'C', 'D'],
      'cholesterol test': ['Lipid profile'],
    });
  });

  test('handles empty input gracefully', async () => {
    mockClient.responses.create.mockResolvedValue({ output_parsed: {} });
    const result = await callLLM('', topN, mockClient);
    expect(result).toEqual({});
  });

  test('passes arrays shorter than topN', async () => {
    mockClient.responses.create.mockResolvedValue({
      output_parsed: {
        'blood sugar check': ['Glucose monitoring'],
        'cholesterol test': [],
      },
    });
    const result = await callLLM(prompt, topN, mockClient);
    expect(result).toEqual({
      'blood sugar check': ['Glucose monitoring'],
      'cholesterol test': [],
    });
  });
});

describe('llmMap', () => {
  test('stub', () => {
    expect(() => llmMap()).toThrow();
  });
});
