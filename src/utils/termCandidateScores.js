import Types from '../types.js';

/**
 * Sums scores of repeated
 * {@link Types.ScoredTermCandidatePair ScoredTermCandidatePair} occurrences.
 * @param {Types.ScoredTermCandidatePair[][]} scoredTermCandidateOutputs
 * List of `ScoredTermCandidatePair` inputs.
 * @returns {Types.AggregatedTermCandidateScores}
 * `AggregatedTermCandidateScores` output with values equal to the summed scores
 * of each term-candidate pair.
 */
const sumTermCandidateScores = (scoredTermCandidateOutputs) =>
  scoredTermCandidateOutputs
    .flat()
    .reduce((aggregated, { term, candidate, score }) => {
      const result = aggregated;
      if (!Object.hasOwn(result, term))
        Object.defineProperty(result, term, {
          value: {},
          writable: true,
          enumerable: true,
          configurable: true,
        });
      if (!Object.hasOwn(result[term], candidate))
        Object.defineProperty(result[term], candidate, {
          value: 0,
          writable: true,
          enumerable: true,
          configurable: true,
        });
      result[term][candidate] += score;
      return result;
    }, {});

/**
 * Counts repeated occurrences of
 * {@link Types.ScoredTermCandidatePair ScoredTermCandidatePair} values.
 * @param {Types.ScoredTermCandidatePair[][]} scoredTermCandidateOutputs
 * List of `ScoredTermCandidatePair` inputs.
 * @returns {Types.AggregatedTermCandidateScores}
 * `AggregatedTermCandidateScores` output with values equal to the counted
 * occurrences of each term-candidate pair.
 */
const countTermCandidateScores = (scoredTermCandidateOutputs) =>
  scoredTermCandidateOutputs
    .flat()
    .reduce((aggregated, { term, candidate }) => {
      const result = aggregated;
      if (!Object.hasOwn(result, term))
        Object.defineProperty(result, term, {
          value: {},
          writable: true,
          enumerable: true,
          configurable: true,
        });
      if (!Object.hasOwn(result[term], candidate))
        Object.defineProperty(result[term], candidate, {
          value: 0,
          writable: true,
          enumerable: true,
          configurable: true,
        });
      result[term][candidate] += 1;
      return result;
    }, {});

/**
 * Averages scores of repeated
 * {@link Types.ScoredTermCandidatePair ScoredTermCandidatePair} occurrences.
 * @param {Types.ScoredTermCandidatePair[][]} scoredTermCandidateOutputs
 * List of `ScoredTermCandidatePair` inputs.
 * @returns {Types.AggregatedTermCandidateScores}
 * `AggregatedTermCandidateScores` output with values equal to the average score
 * of each term-candidate pair.
 */
const averageTermCandidateScores = (scoredTermCandidateOutputs) => {
  const sums = sumTermCandidateScores(scoredTermCandidateOutputs);
  const counts = countTermCandidateScores(scoredTermCandidateOutputs);

  return Object.fromEntries(
    Object.entries(sums).map(([term, candidates]) => [
      term,
      Object.fromEntries(
        Object.entries(candidates).map(([candidate, sum]) => [
          candidate,
          sum / counts[term][candidate],
        ])
      ),
    ])
  );
};

export {
  averageTermCandidateScores,
  countTermCandidateScores,
  sumTermCandidateScores,
};
