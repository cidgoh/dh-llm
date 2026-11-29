import path from 'path';
import { MappingEvaluationResolver } from '../../../src/index.js';
import Types from '../../../src/types.js';
import buildMappingEvaluationTestTbl from '../test-tables/buildMappingEvaluationTestTbl.js';
import goldenSnapshot from '../snapshot_helpers/goldenSnapshot.js';

const GOLDEN_DIR = path.join('test', 'golden', 'mapping-evaluation');

/**
 * Converts a `MappingEvaluationResult` into `RBOComparableOutputs`.
 * @param {Types.MappingEvaluationResult} result
 * `MappingEvaluationResult` input.
 * @returns {Types.RBOComparableOutputs}
 * `RBOComparableOutputs` output.
 */
const toComparable = (result) =>
  result.flatMap(({ results }) =>
    results.map(({ input, output }) => ({ input, output }))
  );

/**
 * Registers snapshot tests for `MappingEvaluationResolver`.
 * @param {Types.LlmClient} client
 * `LlmClient` input.
 * @param {Types.ClientModels} clientModels
 * `ClientModels` input.
 * @param {boolean} [generateGolden]
 * See {@link goldenSnapshot} `generateGolden` parameter.
 */
const registerMappingEvaluationTests = (
  client,
  clientModels,
  generateGolden = false
) => {
  buildMappingEvaluationTestTbl().forEach(
    ({ dhSchemaName, dhSchema, mappingEvaluationMap }) => {
      describe(dhSchemaName, () => {
        Object.entries(mappingEvaluationMap).forEach(
          ([slot, mappingEvaluation]) => {
            describe(slot, () => {
              MappingEvaluationResolver.mappingFns.forEach((mappingFnName) => {
                const timeout = ['embedMap', 'llmMap', 'embedLlmMap'].includes(
                  mappingFnName
                )
                  ? 300000
                  : 5000;

                test.concurrent(
                  mappingFnName,
                  async () => {
                    const instance = new MappingEvaluationResolver(
                      mappingEvaluation,
                      dhSchema,
                      client,
                      clientModels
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
                        if (mappingFnName === 'llmMap') {
                          return;
                        }

                        if (
                          ['embedMap', 'embedLlmMap'].includes(mappingFnName)
                        ) {
                          if (previousGolden) {
                            expect(toComparable(result)).toMatchRBOSnapshot(
                              toComparable(previousGolden)
                            );
                          }
                          return;
                        }

                        expect(result).toMatchSnapshot();
                      },
                      generateGolden
                    );
                  },
                  timeout
                );
              });
            });
          }
        );
      });
    }
  );
};

export default registerMappingEvaluationTests;
