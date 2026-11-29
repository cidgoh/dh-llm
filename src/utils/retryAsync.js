/**
 * Retries an asynchronous operation up to `maxAttempts` times until it
 * succeeds.
 * @template T
 * @param {() => Promise<T>} operation
 * Asynchronous operation to retry.
 * @param {number} maxAttempts
 * Maximum number of attempts.
 * @returns {Promise<T>}
 * Result of the successful operation.
 * @throws {Error}
 * Error from the final attempt if all attempts fail.
 */
const retryAsync = async (operation, maxAttempts) => {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      return await operation();
    } catch (error) {
      lastError = error;
      // eslint-disable-next-line no-console
      console.warn(`Attempt ${attempt}/${maxAttempts} failed:`, error);
      if (attempt === maxAttempts) {
        throw lastError;
      }
    }
  }

  throw new Error('Unexpected retry loop termination');
};

export default retryAsync;
