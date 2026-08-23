import Fuse from 'fuse.js';
import fc from 'fast-check';
import fuzzyMap from '../../../src/mappings/singleInputTerm/fuzzyMapping.js';
import { arbMappingRequestFixture } from '../../fixtures/sharedFixtures.js';
import preprocessStr from '../../../src/utils/preprocessing.js';

describe('fuzzyMap', () => {
  const baseMappingRequest = {
    fieldName: 'someField',
    fieldDescription: 'Some field description',
    inputTerms: [],
    targetTerms: [' FOO', 'bar', 'ham'],
  };

  test('arbMappingRequest pseudo-oracle', () => {
    fc.assert(
      fc.property(arbMappingRequestFixture, (mappingRequest) => {
        const { targetTerms } = mappingRequest;
        const normalizedTargetTermsObj = Object.create(null);
        const normalizedTargetTermsArr = [];
        for (let i = 0; i < targetTerms.length; i += 1) {
          const targetTerm = targetTerms[i];
          const normalizedTargetTerm = preprocessStr(targetTerm);
          if (!Object.hasOwn(normalizedTargetTermsObj, normalizedTargetTerm)) {
            normalizedTargetTermsArr[normalizedTargetTermsArr.length] =
              normalizedTargetTerm;
          }
          normalizedTargetTermsObj[normalizedTargetTerm] = targetTerm;
        }
        const fuse = new Fuse(normalizedTargetTermsArr, { threshold: 0.5 });
        const { inputTerms } = mappingRequest;
        const result = {};
        for (let i = 0; i < inputTerms.length; i += 1) {
          const inputTerm = inputTerms[i];
          const normalizedInputTerm = preprocessStr(inputTerm);
          // These are still normalized
          const mappedTerms = fuse.search(normalizedInputTerm);
          // Let's un-normalize them
          for (let j = 0; j < mappedTerms.length; j += 1) {
            mappedTerms[j] = normalizedTargetTermsObj[mappedTerms[j].item];
          }
          Object.defineProperty(result, inputTerm, {
            value: mappedTerms.slice(0, 5),
            writable: true,
            enumerable: true,
            configurable: true,
          });
        }
        expect(fuzzyMap(mappingRequest, 5)).toStrictEqual(result);
      })
    );
  });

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
