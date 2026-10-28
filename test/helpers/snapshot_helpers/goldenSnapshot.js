import fs from 'fs';
import path from 'path';

/**
 * Writes output to golden file.
 * @param {object} output
 * Output to write
 * @param {string} goldenFilePath
 * Path to the golden JSON file.
 */
const writeGolden = (output, goldenFilePath) => {
  fs.mkdirSync(path.dirname(goldenFilePath), { recursive: true });
  fs.writeFileSync(goldenFilePath, JSON.stringify(output, null, 2));
};

/**
 * Compares received JSON type object against a previous golden JSON file, or
 * generates a new golden JSON file.
 * On assertion failure, always writes the received object to the golden file.
 * @param {object} output
 * Received JSON type object.
 * @param {string} goldenFilePath
 * Path to the golden JSON file.
 * @param {Function} assertion
 * Callback receiving `output` and the parsed object from `goldenFilePath`.
 * @param {boolean} [generateGolden]
 * Whether to overwrite the golden file without running assertions.
 */
const goldenSnapshot = (
  output,
  goldenFilePath,
  assertion,
  generateGolden = false
) => {
  if (generateGolden) {
    writeGolden(output, goldenFilePath);
    return;
  }

  const previousGolden = fs.existsSync(goldenFilePath)
    ? JSON.parse(fs.readFileSync(goldenFilePath, 'utf8'))
    : null;

  try {
    assertion(output, previousGolden);
  } catch (error) {
    writeGolden(output, goldenFilePath);
    throw error;
  }
};

export default goldenSnapshot;
