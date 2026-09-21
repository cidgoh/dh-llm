import Types from '../types.js';

const { ScoredTermCandidatePairCollection } = Types;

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
 * term-candidate occurrences across a
 * {@link ScoredTermCandidatePairCollection ScoredTermCandidatePairCollection}.
 * @param {ScoredTermCandidatePairCollection} scoredTermCandidatePairCollection
 * `ScoredTermCandidatePairCollection` input.
 * @returns {Types.TermCandidateScores}
 * `TermCandidateScores` output.
 */
const sumTermCandidatePairCollection = (scoredTermCandidatePairCollection) =>
  scoredTermCandidatePairCollection
    .flat()
    .reduce((termCandidateScores, { term, candidate, score }) => {
      const result = termCandidateScores;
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
 * term-candidate occurrences across a
 * {@link ScoredTermCandidatePairCollection ScoredTermCandidatePairCollection}.
 * @param {ScoredTermCandidatePairCollection} scoredTermCandidatePairCollection
 * `ScoredTermCandidatePairCollection` input.
 * @returns {Types.TermCandidateScores}
 * `TermCandidateScores` output.
 */
const countTermCandidatePairCollection = (scoredTermCandidatePairCollection) =>
  scoredTermCandidatePairCollection
    .flat()
    .reduce((termCandidateScores, { term, candidate }) => {
      const result = termCandidateScores;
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
 * term-candidate occurrences across a
 * {@link ScoredTermCandidatePairCollection ScoredTermCandidatePairCollection}.
 * @param {ScoredTermCandidatePairCollection} scoredTermCandidatePairCollection
 * `ScoredTermCandidatePairCollection` input.
 * @returns {Types.TermCandidateScores}
 * `TermCandidateScores` output.
 */
const averageTermCandidatePairCollection = (
  scoredTermCandidatePairCollection
) => {
  const sums = sumTermCandidatePairCollection(
    scoredTermCandidatePairCollection
  );
  const counts = countTermCandidatePairCollection(
    scoredTermCandidatePairCollection
  );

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

/**
 * Groups candidate scores by descending score, with each candidate in a group
 * falling within `margin` of the highest-scoring candidate in that group.
 *
 * Used by {@link rankTermCandidateScoresByMargin} to group the candidate
 * scores for each term before ranking.
 * @param {{[candidate: string]: number}} candidateScores
 * Candidate scores for a single input term.
 * @param {number} margin
 * Maximum score difference from the highest-scoring candidate in a group.
 * @returns {[string, number][][]}
 * Groups of candidate-score entries ordered by descending score.
 * @example
 * const candidateScores = {
 *   apple: 0.95,
 *   apples: 0.92,
 *   pear: 0.80,
 *   pears: 0.78,
 * };
 *
 * groupCandidateScoresByMargin(candidateScores, 0.05);
 * // => [
 * //      [
 * //        ['apple', 0.95],
 * //        ['apples', 0.92],
 * //      ],
 * //      [
 * //        ['pear', 0.80],
 * //        ['pears', 0.78],
 * //      ],
 * //    ]
 */
const groupCandidateScoresByMargin = (candidateScores, margin) =>
  Object.entries(candidateScores)
    .sort(([, scoreA], [, scoreB]) => scoreB - scoreA)
    .reduce((candidateGroups, candidateScore) => {
      const currentGroup = candidateGroups.at(-1);
      const groupLeader = currentGroup?.[0];

      if (
        !groupLeader ||
        groupLeader[1] - candidateScore[1] > margin + Number.EPSILON
      ) {
        candidateGroups.push([candidateScore]);
      } else {
        currentGroup.push(candidateScore);
      }

      return candidateGroups;
    }, []);

/**
 * Converts {@link Types.TermCandidateScores TermCandidateScores} to
 * {@link Types.TermCandidates TermCandidates} by ranking candidates for each
 * term by score from highest to lowest and grouping candidates whose scores
 * are within `margin` of the highest score in their group.
 *
 * Candidates within the same group are ordered lexicographically. Ranked
 * candidates are limited to a maximum of `topN` candidates per term.
 * @param {Types.TermCandidateScores} termCandidateScores
 * `TermCandidateScores` input.
 * @param {number} margin
 * Maximum score difference from the highest-scoring candidate in a group.
 * @param {number} topN
 * Maximum number of candidates to return per term.
 * @returns {Types.TermCandidates}
 * `TermCandidates` output.
 */
const rankTermCandidateScoresByMargin = (termCandidateScores, margin, topN) =>
  Object.fromEntries(
    Object.entries(termCandidateScores).map(([term, candidateScores]) => [
      term,
      groupCandidateScoresByMargin(candidateScores, margin)
        .map((group) =>
          [...group].sort(([candidateA], [candidateB]) =>
            candidateA.localeCompare(candidateB)
          )
        )
        .flat()
        .slice(0, topN)
        .map(([candidate]) => candidate),
    ])
  );

export {
  averageTermCandidatePairCollection,
  countTermCandidatePairCollection,
  groupCandidateScoresByMargin,
  normalizedBordaScoreTermCandidates,
  rankTermCandidateScores,
  rankTermCandidateScoresByMargin,
  sumTermCandidatePairCollection,
  termCandidatePairsFromTermCandidates,
};
