import Types from '../../src/types';

/**
 * TODO
 * @param {Types.MappingTermsResults} received - TODO
 * @param {Types.MappingTermsResults} expected - TODO
 * @param {number} p - A value between 0 and 1 that controls how top-weighted
 *  the RBO score is.
 * @returns {{ pass: boolean, message: () => string }} TODO
 */
// TODO remove
// eslint-disable-next-line no-unused-vars
const toMatchRBOSnapshot = (received, expected, p = 0.9) => ({
  pass: false,
  // TODO remove
  // eslint-disable-next-line
  message: () => '',
});

export default toMatchRBOSnapshot;
