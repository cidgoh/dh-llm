import Types from '../types.js';

// TODO rename file

/**
 * Converts {@link Types.TermCandidates TermCandidates} to
 * {@link Types.TermCandidatePairs TermCandidatePairs}.
 * @param {Types.TermCandidates} termCandidates
 * `TermCandidates` input.
 * @returns {Types.TermCandidatePairs}
 * `TermCandidatePairs` output.
 */
const termCandidatePairsFromTermCandidates = (termCandidates) =>
  Object.entries(termCandidates).flatMap(([term, candidates]) =>
    candidates.map((candidate) => ({ term, candidate }))
  );

/**
 * Converts {@link Types.TermCandidates TermCandidates} to
 * {@link Types.ScoredTermCandidatePairs ScoredTermCandidatePairs} using
 * normalized Borda-style scores based on candidate order.
 * @param {Types.TermCandidates} termCandidates
 * `TermCandidates` input.
 * @returns {Types.ScoredTermCandidatePairs}
 * `ScoredTermCandidatePairs` output.
 */
const normalizedBordaScoreTermCandidates = (termCandidates) =>
  Object.entries(termCandidates).flatMap(([term, candidates]) =>
    candidates.map((candidate, index) => ({
      term,
      candidate,
      score: (candidates.length - index) / candidates.length,
    }))
  );

/**
 * Generates {@link Types.TermCandidateScores} by summing scores of repeated
 * term-candidate occurrences across
 * {@link Types.ScoredTermCandidateOutputs ScoredTermCandidateOutputs}.
 * @param {Types.ScoredTermCandidateOutputs} scoredTermCandidateOutputs
 * `ScoredTermCandidateOutputs` input.
 * @returns {Types.TermCandidateScores}
 * `TermCandidateScores` output.
 */
const sumTermCandidateOutputs = (scoredTermCandidateOutputs) =>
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
 * Generates {@link Types.TermCandidateScores} by counting repeated
 * term-candidate occurrences across
 * {@link Types.ScoredTermCandidateOutputs ScoredTermCandidateOutputs}.
 * @param {Types.ScoredTermCandidateOutputs} scoredTermCandidateOutputs
 * `ScoredTermCandidateOutputs` input.
 * @returns {Types.TermCandidateScores}
 * `TermCandidateScores` output.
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
 * Generates {@link Types.TermCandidateScores} by averaging scores of repeated
 * term-candidate occurrences across
 * {@link Types.ScoredTermCandidateOutputs ScoredTermCandidateOutputs}.
 * @param {Types.ScoredTermCandidateOutputs} scoredTermCandidateOutputs
 * `ScoredTermCandidateOutputs` input.
 * @returns {Types.TermCandidateScores}
 * `TermCandidateScores` output.
 */
const averageTermCandidateScores = (scoredTermCandidateOutputs) => {
  const sums = sumTermCandidateOutputs(scoredTermCandidateOutputs);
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

/**
 * Converts {@link Types.TermCandidateScores TermCandidateScores} to
 * {@link Types.TermCandidates TermCandidates} by ranking candidates for each
 * term by score from highest to lowest and returning a maximum of `topN`
 * candidates per term.
 *
 * Candidates with equal scores are ordered lexicographically.
 * @param {Types.TermCandidateScores} termCandidateScores
 * `TermCandidateScores` input.
 * @param {number} topN
 * Maximum number of candidates to return per term.
 * @returns {Types.TermCandidates}
 * `TermCandidates` output.
 */
const rankTermCandidateScores = (termCandidateScores, topN) =>
  Object.fromEntries(
    Object.entries(termCandidateScores).map(([term, candidateScores]) => [
      term,
      Object.entries(candidateScores)
        .sort(
          ([candidateA, scoreA], [candidateB, scoreB]) =>
            scoreB - scoreA || candidateA.localeCompare(candidateB)
        )
        .slice(0, topN)
        .map(([candidate]) => candidate),
    ])
  );

export {
  averageTermCandidateScores,
  countTermCandidateScores,
  normalizedBordaScoreTermCandidates,
  rankTermCandidateScores,
  sumTermCandidateOutputs,
  termCandidatePairsFromTermCandidates,
};
