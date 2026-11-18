import pLimit from 'p-limit';

/**
 * Generates LLM outputs from batches of items by generating a prompt for
 * each batch and executing an LLM operation `samplesPerBatch` times.
 *
 * At most `concurrency` LLM operations are executed concurrently.
 * @template T, R
 * @param {T[][]} batches
 * Input items divided into sequential batches.
 * @param {number} samplesPerBatch
 * Number of repeated LLM operations to execute for each batch.
 * @param {number} concurrency
 * Maximum number of concurrent LLM calls.
 * @param {(batch: T[]) => string} generatePrompt
 * Function that generates an LLM prompt for each batch.
 * @param {(prompt: string, batch: T[]) => Promise<R>} generateOutput
 * Asynchronous function that generates and parses an LLM response for a batch.
 * @returns {Promise<R[]>}
 * Generated LLM outputs across all batches and samples.
 */
const generateLlmOutputsByBatch = async (
  batches,
  samplesPerBatch,
  concurrency,
  generatePrompt,
  generateOutput
) => {
  const limit = pLimit(concurrency);

  const calls = batches.flatMap((batch, batchIndex) => {
    const prompt = generatePrompt(batch);

    return Array.from({ length: samplesPerBatch }, (_, sampleIndex) =>
      limit(async () => {
        // eslint-disable-next-line no-console
        console.log(
          `[generateOutputsByBatch] ` +
            `Batch ${batchIndex + 1} of ${batches.length}, ` +
            `sample ${sampleIndex + 1} of ${samplesPerBatch} ` +
            `(size ${batch.length})`
        );

        return generateOutput(prompt, batch);
      })
    );
  });

  return Promise.all(calls);
};

export default generateLlmOutputsByBatch;
