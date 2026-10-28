import path from 'path';
import { DataHarmonizerSlotResolver } from '../../../src/index.js';
import Types from '../../../src/types.js';
import buildDataHarmonizerSlotTestTbl from '../test-tables/buildDataHarmonizerSlotTestTbl.js';
import goldenSnapshot from '../snapshot_helpers/goldenSnapshot.js';

const GOLDEN_DIR = path.join('test', 'golden', 'dataHarmonizerSlotResolver');

/**
 * Converts `MappingResult` into `RBOComparableOutputs`.
 * @param {Types.MappingResult} result
 * `MappingResult` input.
 * @returns {Types.RBOComparableOutputs}
 * `RBOComparableOutputs` output.
 */
const toComparable = (result) =>
  Object.entries(result).map(([input, output]) => ({ input, output }));

/**
 * Registers snapshot tests for `DataHarmonizerSlotResolver`.
 * @param {boolean} [generateGolden]
 * See {@link goldenSnapshot} `generateGolden` parameter.
 */
const registerDataHarmonizerSlotTests = (generateGolden = false) => {
  buildDataHarmonizerSlotTestTbl().forEach(
    ({ dhSchemaName, dhSchema, dhSlotFixtureMap }) => {
      describe(dhSchemaName, () => {
        Object.entries(dhSlotFixtureMap).forEach(([slot, fixture]) => {
          describe(slot, () => {
            ['llmMap', 'embedLlmMap'].forEach((mappingFnName) => {
              test.concurrent(
                mappingFnName,
                async () => {
                  const instance = new DataHarmonizerSlotResolver(
                    dhSchema,
                    fixture.slotName,
                    fixture.inputVals
                  );

                  const output = await instance[mappingFnName]();

                  const goldenFilePath = path.join(
                    GOLDEN_DIR,
                    dhSchemaName,
                    slot,
                    `${slot}.${mappingFnName}.json`
                  );

                  goldenSnapshot(
                    output,
                    goldenFilePath,
                    (result, previousGolden) => {
                      if (mappingFnName === 'embedLlmMap' && previousGolden) {
                        expect(toComparable(result)).toMatchRBOSnapshot(
                          toComparable(previousGolden)
                        );
                      }
                    },
                    generateGolden
                  );
                },
                300000
              );
            });
          });
        });
      });
    }
  );
};

export default registerDataHarmonizerSlotTests;
