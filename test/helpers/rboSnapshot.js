import Types from '../../src/types';

/**
 * TODO
 * @param {Types.MappingTermsResults} received - TODO
 * @param {Types.MappingTermsResults} expected - TODO
 * @param {number} threshold - A value between 0 and 1 that is the minimum RBO
 *  score required for a comparison to pass.
 * @param {number} p - A value between 0 and 1 that controls how top-weighted
 *  the RBO score is.
 * @returns {{ pass: boolean, message: () => string }} TODO
 */
// TODO remove
// eslint-disable-next-line no-unused-vars
const toMatchRBOSnapshot = (received, expected, threshold = 0.7, p = 0.9) => ({
  pass: false,
  // TODO remove
  // eslint-disable-next-line
  message: () => '',
});

export default toMatchRBOSnapshot;
