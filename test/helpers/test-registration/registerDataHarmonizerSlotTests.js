import path from 'path';
import { DataHarmonizerSlotResolver } from '../../../src/index.js';
import Types from '../../../src/types.js';
import buildDataHarmonizerSlotTestTbl from '../test-tables/buildDataHarmonizerSlotTestTbl.js';
import goldenSnapshot from '../snapshot_helpers/goldenSnapshot.js';

const GOLDEN_DIR = path.join('test', 'golden', 'dataharmonizer-slot');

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
 * @param {Types.LlmClient} client
 * `LlmClient` input.
 * @param {Types.ClientModels} clientModels
 * `ClientModels` input.
 * @param {boolean} [generateGolden]
 * See {@link goldenSnapshot} `generateGolden` parameter.
 */
const registerDataHarmonizerSlotTests = (
  client,
  clientModels,
  generateGolden = false
) => {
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
                    fixture.inputVals,
                    client,
                    clientModels
                  );

                  const options = {};
                  // This allows for consistent snapshots
                  if (mappingFnName === 'embedLlmMap') {
                    options.topN = 10;
                    options.topK = 10;
                  }
                  const output = await instance[mappingFnName](options);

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
