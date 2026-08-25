import fuzzyMap from '../../../src/mappings/singleInputTerm/fuzzyMapping.js';

describe('fuzzyMap', () => {
  const baseMappingRequest = {
    fieldName: 'someField',
    fieldDescription: 'Some field description',
    inputTerms: [],
    targetTerms: [' FOO', 'bar', 'ham'],
  };

  test('Maps fuzzy matches', () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['fo'],
    };
    expect(fuzzyMap(mappingRequest)).toEqual({
      fo: [' FOO'],
    });
  });

  test('Returns empty array when no mapping found', () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['xyz'],
    };
    expect(fuzzyMap(mappingRequest)).toEqual({
      xyz: [],
    });
  });

  test('Maps multiple input terms', () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['fo', 'baar', 'xyz'],
    };
    expect(fuzzyMap(mappingRequest)).toEqual({
      fo: [' FOO'],
      baar: ['bar'],
      xyz: [],
    });
  });

  test('Returns empty result for empty inputTerms', () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: [],
    };
    expect(fuzzyMap(mappingRequest)).toEqual({});
  });

  test('Returns topN candidates in ranked order', () => {
    const mappingRequest = {
      fieldName: 'someField',
      fieldDescription: 'Some field description',
      inputTerms: ['ar'],
      targetTerms: ['Heart Attack', 'Stroke', 'Myocardial Infarction'],
    };
    const result = fuzzyMap(mappingRequest, 2);
    expect(result.ar).toHaveLength(2);
    expect(result.ar).toEqual(['Heart Attack', 'Myocardial Infarction']);
  });
});
