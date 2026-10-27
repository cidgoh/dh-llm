import fs from 'fs';
import path from 'path';

/**
 * Runs a snapshot assertion against the current output and previous golden
 * result, writing the current output to disk if the assertion fails.
 * @param {object} output
 * Current mapping result.
 * @param {string} goldenFilePath
 * Path to the golden JSON file.
 * @param {Function} assertion
 * Callback receiving the current output and previous golden result.
 */
const goldenSnapshot = (output, goldenFilePath, assertion) => {
  let previousGolden = null;

  if (fs.existsSync(goldenFilePath)) {
    previousGolden = JSON.parse(fs.readFileSync(goldenFilePath, 'utf8'));
  }

  try {
    assertion(output, previousGolden);
  } catch (err) {
    fs.mkdirSync(path.dirname(goldenFilePath), { recursive: true });
    fs.writeFileSync(goldenFilePath, JSON.stringify(output, null, 2));
    throw err;
  }
};

export default goldenSnapshot;
