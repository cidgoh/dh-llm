import fc from 'fast-check';
import { arbMappingRequestFixture } from '../../fixtures/sharedFixtures.js';
import normalizedExactMap from '../../../src/mappings/singleInputTerm/normalizedExactMapping.js';
import preprocessStr from '../../../src/utils/preprocessStr.js';

describe('normalizedExactMap', () => {
  const baseMappingRequest = {
    fieldName: 'someField',
    fieldDescription: 'Some field description',
    inputTerms: [],
    targetTerms: [' FOO', 'bar', 'ham'],
  };

  test('normalizedExactMap pseudo-oracle', () => {
    fc.assert(
      fc.property(arbMappingRequestFixture, (mappingRequest) => {
        const { targetTerms } = mappingRequest;
        const normalizedTargetTermsObj = Object.create(null);
        for (let i = 0; i < targetTerms.length; i += 1) {
          const targetTerm = targetTerms[i];
          normalizedTargetTermsObj[preprocessStr(targetTerm)] = targetTerm;
        }
        const { inputTerms } = mappingRequest;
        const result = {};
        for (let i = 0; i < inputTerms.length; i += 1) {
          const inputTerm = inputTerms[i];
          const normalizedInputTerm = preprocessStr(inputTerm);
          let mappedTerms;
          if (Object.hasOwn(normalizedTargetTermsObj, normalizedInputTerm)) {
            mappedTerms = [normalizedTargetTermsObj[normalizedInputTerm]];
          } else {
            mappedTerms = [];
          }
          Object.defineProperty(result, inputTerm, {
            value: mappedTerms,
            writable: true,
            enumerable: true,
            configurable: true,
          });
        }
        expect(normalizedExactMap(mappingRequest)).toStrictEqual(result);
      })
    );
  });

  test('Maps normalized exact matches', () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['foo'],
    };
    expect(normalizedExactMap(mappingRequest)).toEqual({
      foo: [' FOO'],
    });
  });

  test('Returns empty array when no mapping found', () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['baz'],
    };
    expect(normalizedExactMap(mappingRequest)).toEqual({
      baz: [],
    });
  });

  test('Maps multiple input terms', () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: ['foo', 'BAR', 'baz'],
    };
    expect(normalizedExactMap(mappingRequest)).toEqual({
      foo: [' FOO'],
      BAR: ['bar'],
      baz: [],
    });
  });

  test('Returns empty result for empty inputTerms', () => {
    const mappingRequest = {
      ...baseMappingRequest,
      inputTerms: [],
    };
    expect(normalizedExactMap(mappingRequest)).toEqual({});
  });
});
