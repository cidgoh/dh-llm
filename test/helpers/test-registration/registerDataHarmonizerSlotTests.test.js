import { jest } from '@jest/globals';
import path from 'path';

jest.unstable_mockModule('../../../src/index.js', () => ({
  DataHarmonizerSlotResolver: jest.fn(),
}));

jest.unstable_mockModule(
  '../test-tables/buildDataHarmonizerSlotTestTbl.js',
  () => ({
    default: jest.fn(),
  })
);

jest.unstable_mockModule('../snapshot_helpers/goldenSnapshot.js', () => ({
  default: jest.fn(),
}));

const { DataHarmonizerSlotResolver } = await import('../../../src/index.js');
const { default: buildDataHarmonizerSlotTestTbl } = await import(
  '../test-tables/buildDataHarmonizerSlotTestTbl.js'
);
const { default: goldenSnapshot } = await import(
  '../snapshot_helpers/goldenSnapshot.js'
);
const { default: registerDataHarmonizerSlotTests } = await import(
  './registerDataHarmonizerSlotTests.js'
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

const dhSlotFixtureMap = {
  someSlot: {
    slotName: 'someSlot',
    inputVals: ['apple', 'banana'],
  },
};

const output = {
  apple: ['foo'],
  banana: ['bar'],
};

const testTable = [
  {
    dhSchemaName: 'exampleSchema',
    dhSchema,
    dhSlotFixtureMap,
  },
];

describe('registerDataHarmonizerSlotTests', () => {
  let originalDescribe;
  let originalTestConcurrent;
  let registeredTests;

  beforeEach(() => {
    jest.clearAllMocks();
    registeredTests = [];
    buildDataHarmonizerSlotTestTbl.mockReturnValue(testTable);
    DataHarmonizerSlotResolver.mockImplementation(() => ({
      llmMap: jest.fn().mockResolvedValue(output),
      embedLlmMap: jest.fn().mockResolvedValue(output),
    }));
    // Execute assertions immediately instead of reading/writing files.
    goldenSnapshot.mockImplementation((result, filePath, assertion) => {
      assertion(result, null);
    });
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
    registerDataHarmonizerSlotTests(mockClient, mockClientModels);
    expect(buildDataHarmonizerSlotTestTbl).toHaveBeenCalledTimes(1);
    expect(registeredTests.map(({ name }) => name)).toEqual([
      'llmMap',
      'embedLlmMap',
    ]);
  });

  test('uses appropriate timeouts', () => {
    registerDataHarmonizerSlotTests(mockClient, mockClientModels);
    expect(
      registeredTests.map(({ name, timeout }) => ({
        name,
        timeout,
      }))
    ).toEqual([
      { name: 'llmMap', timeout: 300000 },
      { name: 'embedLlmMap', timeout: 300000 },
    ]);
  });

  test('constructs resolver with schema/fixtures/client/models', async () => {
    registerDataHarmonizerSlotTests(mockClient, mockClientModels);
    await registeredTests[0].callback();
    expect(DataHarmonizerSlotResolver).toHaveBeenCalledWith(
      dhSchema,
      'someSlot',
      ['apple', 'banana'],
      mockClient,
      mockClientModels
    );
  });

  test('calls the selected mapping function', async () => {
    registerDataHarmonizerSlotTests(mockClient, mockClientModels);
    await registeredTests[1].callback();
    const instance = DataHarmonizerSlotResolver.mock.results[0].value;
    expect(instance.embedLlmMap).toHaveBeenCalledTimes(1);
    expect(instance.llmMap).not.toHaveBeenCalled();
  });

  test('passes output and golden file path to goldenSnapshot', async () => {
    registerDataHarmonizerSlotTests(mockClient, mockClientModels);
    await registeredTests[0].callback();
    expect(goldenSnapshot).toHaveBeenCalledWith(
      output,
      path.join(
        'test',
        'golden',
        'dataharmonizer-slot',
        'exampleSchema',
        'someSlot',
        'someSlot.llmMap.json'
      ),
      expect.any(Function),
      false
    );
  });

  test('skips RBO comparison when no previous golden exists', async () => {
    registerDataHarmonizerSlotTests(mockClient, mockClientModels);
    await registeredTests[1].callback();
    expect(goldenSnapshot).toHaveBeenCalledTimes(1);
    const assertion = goldenSnapshot.mock.calls[0][2];
    expect(() => assertion(output, null)).not.toThrow();
  });

  test('skips LLM snapshot comparison', async () => {
    registerDataHarmonizerSlotTests(mockClient, mockClientModels);
    const llmTest = registeredTests.find(({ name }) => name === 'llmMap');
    await llmTest.callback();
    const assertion = goldenSnapshot.mock.calls[0][2];
    expect(() => assertion(output, null)).not.toThrow();
  });

  test('registers tests for multiple slots', () => {
    buildDataHarmonizerSlotTestTbl.mockReturnValue([
      {
        dhSchemaName: 'exampleSchema',
        dhSchema,
        dhSlotFixtureMap: {
          first: { slotName: 'first', inputVals: ['a'] },
          second: { slotName: 'second', inputVals: ['b'] },
        },
      },
    ]);
    registerDataHarmonizerSlotTests(mockClient, mockClientModels);
    expect(registeredTests).toHaveLength(4);
  });

  test('registers no tests when table is empty', () => {
    buildDataHarmonizerSlotTestTbl.mockReturnValue([]);
    registerDataHarmonizerSlotTests(mockClient, mockClientModels);
    expect(registeredTests).toEqual([]);
  });

  test('passes consistent options to embedLlmMap', async () => {
    registerDataHarmonizerSlotTests(mockClient, mockClientModels);
    const embedTest = registeredTests.find(
      ({ name }) => name === 'embedLlmMap'
    );
    await embedTest.callback();
    const instance = DataHarmonizerSlotResolver.mock.results[0].value;
    expect(instance.embedLlmMap).toHaveBeenCalledWith({
      topN: 10,
      topK: 10,
    });
  });
});
