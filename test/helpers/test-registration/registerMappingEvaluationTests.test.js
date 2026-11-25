import { jest } from '@jest/globals';
import path from 'path';

jest.unstable_mockModule('../../../src/index.js', () => ({
  MappingEvaluationResolver: jest.fn(),
}));

jest.unstable_mockModule(
  '../test-tables/buildMappingEvaluationTestTbl.js',
  () => ({
    default: jest.fn(),
  })
);

jest.unstable_mockModule('../snapshot_helpers/goldenSnapshot.js', () => ({
  default: jest.fn(),
}));

const { MappingEvaluationResolver } = await import('../../../src/index.js');
const { default: buildMappingEvaluationTestTbl } = await import(
  '../test-tables/buildMappingEvaluationTestTbl.js'
);
const { default: goldenSnapshot } = await import(
  '../snapshot_helpers/goldenSnapshot.js'
);
const { default: registerMappingEvaluationTests } = await import(
  './registerMappingEvaluationTests.js'
);

const mockClient = {
  chat: {
    completions: {
      create: jest.fn(),
    },
  },
  embeddings: {
    create: jest.fn(),
  },
};

const mockClientModels = {
  chat: 'test-chat-model',
  embedding: 'test-embedding-model',
};

const dhSchema = { slots: {} };

const mappingEvaluation = {
  slot: 'someSlot',
  terms: {
    canonical: ['apple', 'banana'],
  },
};

const output = [
  {
    category: 'canonical',
    results: [
      { input: 'apple', output: ['foo'], transformed: true },
      { input: 'banana', output: ['bar'], transformed: true },
    ],
  },
];

const previousGolden = [
  {
    category: 'canonical',
    results: [
      { input: 'apple', output: ['foo'], transformed: true },
      { input: 'banana', output: ['bar'], transformed: true },
    ],
  },
];

const comparableOutput = [
  { input: 'apple', output: ['foo'] },
  { input: 'banana', output: ['bar'] },
];

const testTable = [
  {
    dhSchemaName: 'exampleSchema',
    dhSchema,
    mappingEvaluationMap: {
      someSlot: mappingEvaluation,
    },
  },
];

describe('registerMappingEvaluationTests', () => {
  let originalDescribe;
  let originalTestConcurrent;
  let registeredTests;

  beforeEach(() => {
    jest.clearAllMocks();
    registeredTests = [];
    buildMappingEvaluationTestTbl.mockReturnValue(testTable);
    MappingEvaluationResolver.mappingFns = [
      'normalizedExactMap',
      'embedMap',
      'llmMap',
      'embedLlmMap',
    ];
    MappingEvaluationResolver.mockImplementation(() => ({
      normalizedExactMap: jest.fn().mockResolvedValue(output),
      embedMap: jest.fn().mockResolvedValue(output),
      llmMap: jest.fn().mockResolvedValue(output),
      embedLlmMap: jest.fn().mockResolvedValue(output),
    }));
    // Execute assertions without reading or writing files.
    goldenSnapshot.mockImplementation(
      (result, filePath, assertion, generateGolden) => {
        if (!generateGolden) {
          assertion(result, null);
        }
      }
    );
    originalDescribe = global.describe;
    originalTestConcurrent = test.concurrent;
    global.describe = jest.fn((name, callback) => callback());
    test.concurrent = jest.fn((name, callback, timeout) => {
      registeredTests.push({ name, callback, timeout });
    });
  });

  afterEach(() => {
    global.describe = originalDescribe;
    test.concurrent = originalTestConcurrent;
  });

  test('registers a test for each mapping function', () => {
    registerMappingEvaluationTests(mockClient, mockClientModels);
    expect(buildMappingEvaluationTestTbl).toHaveBeenCalledTimes(1);
    expect(registeredTests.map(({ name }) => name)).toEqual([
      'normalizedExactMap',
      'embedMap',
      'llmMap',
      'embedLlmMap',
    ]);
  });

  test('uses appropriate timeouts', () => {
    registerMappingEvaluationTests(mockClient, mockClientModels);
    expect(
      registeredTests.map(({ name, timeout }) => ({
        name,
        timeout,
      }))
    ).toEqual([
      { name: 'normalizedExactMap', timeout: 5000 },
      { name: 'embedMap', timeout: 300000 },
      { name: 'llmMap', timeout: 300000 },
      { name: 'embedLlmMap', timeout: 300000 },
    ]);
  });

  test('constructs resolver with evaluation/schema/client/models', async () => {
    registerMappingEvaluationTests(mockClient, mockClientModels);
    await registeredTests[0].callback();
    expect(MappingEvaluationResolver).toHaveBeenCalledWith(
      mappingEvaluation,
      dhSchema,
      mockClient,
      mockClientModels
    );
  });

  test('calls the selected mapping function', async () => {
    registerMappingEvaluationTests(mockClient, mockClientModels);
    const embedTest = registeredTests.find(({ name }) => name === 'embedMap');
    await embedTest.callback();
    const instance = MappingEvaluationResolver.mock.results[0].value;
    expect(instance.embedMap).toHaveBeenCalledTimes(1);
    expect(instance.llmMap).not.toHaveBeenCalled();
    expect(instance.embedLlmMap).not.toHaveBeenCalled();
    expect(instance.normalizedExactMap).not.toHaveBeenCalled();
  });

  test('passes output and golden file path to goldenSnapshot', async () => {
    registerMappingEvaluationTests(mockClient, mockClientModels);
    const llmTest = registeredTests.find(({ name }) => name === 'llmMap');
    await llmTest.callback();
    expect(goldenSnapshot).toHaveBeenCalledWith(
      output,
      path.join(
        'test',
        'golden',
        'mapping-evaluation',
        'exampleSchema',
        'someSlot',
        'someSlot.llmMap.json'
      ),
      expect.any(Function),
      false
    );
  });

  test('skips RBO comparison when no previous golden exists', async () => {
    registerMappingEvaluationTests(mockClient, mockClientModels);
    const embedTest = registeredTests.find(({ name }) => name === 'embedMap');
    await embedTest.callback();
    const assertion = goldenSnapshot.mock.calls[0][2];
    expect(() => assertion(output, null)).not.toThrow();
  });

  test('compares flattened results when previous golden exists', async () => {
    registerMappingEvaluationTests(mockClient, mockClientModels);
    const embedTest = registeredTests.find(({ name }) => name === 'embedMap');
    await embedTest.callback();
    const assertion = goldenSnapshot.mock.calls[0][2];
    const originalExpect = global.expect;
    const toMatchRBOSnapshot = jest.fn();
    global.expect = jest.fn(() => ({
      toMatchRBOSnapshot,
    }));
    try {
      assertion(output, previousGolden);
      originalExpect(toMatchRBOSnapshot).toHaveBeenCalledWith(comparableOutput);
      originalExpect(global.expect).toHaveBeenCalledWith(comparableOutput);
    } finally {
      global.expect = originalExpect;
    }
  });

  test('skips LLM snapshot comparison', async () => {
    registerMappingEvaluationTests(mockClient, mockClientModels);
    const llmTest = registeredTests.find(({ name }) => name === 'llmMap');
    await llmTest.callback();
    const assertion = goldenSnapshot.mock.calls[0][2];
    expect(() => assertion(output, previousGolden)).not.toThrow();
  });

  test('uses ordinary Jest snapshots for deterministic methods', async () => {
    registerMappingEvaluationTests(mockClient, mockClientModels);
    const exactTest = registeredTests.find(
      ({ name }) => name === 'normalizedExactMap'
    );
    await exactTest.callback();
    const assertion = goldenSnapshot.mock.calls[0][2];
    const originalExpect = global.expect;
    const toMatchSnapshot = jest.fn();
    global.expect = jest.fn(() => ({
      toMatchSnapshot,
    }));
    try {
      assertion(output, null);
      originalExpect(toMatchSnapshot).toHaveBeenCalledTimes(1);
      originalExpect(global.expect).toHaveBeenCalledWith(output);
    } finally {
      global.expect = originalExpect;
    }
  });

  test('passes generateGolden=true to goldenSnapshot', async () => {
    registerMappingEvaluationTests(mockClient, mockClientModels, true);
    await registeredTests[0].callback();
    expect(goldenSnapshot).toHaveBeenCalledWith(
      output,
      expect.any(String),
      expect.any(Function),
      true
    );
  });

  test('registers tests for multiple slots', () => {
    buildMappingEvaluationTestTbl.mockReturnValue([
      {
        dhSchemaName: 'exampleSchema',
        dhSchema,
        mappingEvaluationMap: {
          first: { slot: 'first', terms: {} },
          second: { slot: 'second', terms: {} },
        },
      },
    ]);
    registerMappingEvaluationTests(mockClient, mockClientModels);
    expect(registeredTests).toHaveLength(8);
  });

  test('registers no tests when table is empty', () => {
    buildMappingEvaluationTestTbl.mockReturnValue([]);
    registerMappingEvaluationTests(mockClient, mockClientModels);
    expect(registeredTests).toEqual([]);
  });
});
