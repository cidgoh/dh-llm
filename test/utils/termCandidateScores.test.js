import fc from 'fast-check';
import { arbScoredTermCandidatePairFixture } from '../fixtures/sharedFixtures.js';
import {
  averageTermCandidatePairCollection,
  countTermCandidatePairCollection,
  groupCandidateScoresByMargin,
  normalizedBordaScoreTermCandidates,
  rankTermCandidateScores,
  rankTermCandidateScoresByMargin,
  sumTermCandidatePairCollection,
  termCandidatePairsFromTermCandidates,
} from '../../src/utils/termCandidateScores.js';
// TODO rename file

describe('termCandidatePairsFromTermCandidates', () => {
  test('converts TermCandidates to TermCandidatePairs', () => {
    const input = {
      term1: ['a', 'b'],
      term2: ['c'],
    };
    const output = termCandidatePairsFromTermCandidates(input);
    expect(output).toStrictEqual([
      { term: 'term1', candidate: 'a' },
      { term: 'term1', candidate: 'b' },
      { term: 'term2', candidate: 'c' },
    ]);
  });

  test('handles empty input', () => {
    expect(termCandidatePairsFromTermCandidates({})).toStrictEqual([]);
  });

  test('ignores terms with no candidates', () => {
    const input = {
      term1: [],
      term2: ['a'],
    };
    expect(termCandidatePairsFromTermCandidates(input)).toStrictEqual([
      { term: 'term2', candidate: 'a' },
    ]);
  });

  test('preserves term and candidate order', () => {
    const input = {
      b: ['2', '3'],
      a: ['1'],
    };
    expect(termCandidatePairsFromTermCandidates(input)).toStrictEqual([
      { term: 'b', candidate: '2' },
      { term: 'b', candidate: '3' },
      { term: 'a', candidate: '1' },
    ]);
  });
});

describe('normalizedBordaScoreTermCandidates', () => {
  test('single term single candidate', () => {
    const termCandidates = {
      canada: ['Canada'],
    };
    const result = normalizedBordaScoreTermCandidates(termCandidates);
    expect(result).toStrictEqual([
      {
        term: 'canada',
        candidate: 'Canada',
        score: 1,
      },
    ]);
  });

  test('single term multiple candidates', () => {
    const termCandidates = {
      canada: ['Canada', 'CAN', 'Canadian'],
    };
    const result = normalizedBordaScoreTermCandidates(termCandidates);
    expect(result).toStrictEqual([
      {
        term: 'canada',
        candidate: 'Canada',
        score: 1,
      },
      {
        term: 'canada',
        candidate: 'CAN',
        score: 2 / 3,
      },
      {
        term: 'canada',
        candidate: 'Canadian',
        score: 1 / 3,
      },
    ]);
  });

  test('multiple terms multiple candidates', () => {
    const termCandidates = {
      canada: ['Canada', 'CAN', 'Canadian'],
      usa: ['United States', 'USA'],
    };
    const result = normalizedBordaScoreTermCandidates(termCandidates);
    expect(result).toStrictEqual([
      {
        term: 'canada',
        candidate: 'Canada',
        score: 1,
      },
      {
        term: 'canada',
        candidate: 'CAN',
        score: 2 / 3,
      },
      {
        term: 'canada',
        candidate: 'Canadian',
        score: 1 / 3,
      },
      {
        term: 'usa',
        candidate: 'United States',
        score: 1,
      },
      {
        term: 'usa',
        candidate: 'USA',
        score: 1 / 2,
      },
    ]);
  });

  test('ignores terms with no candidates', () => {
    const termCandidates = {
      canada: [],
      usa: ['United States'],
    };
    const result = normalizedBordaScoreTermCandidates(termCandidates);
    expect(result).toStrictEqual([
      {
        term: 'usa',
        candidate: 'United States',
        score: 1,
      },
    ]);
  });

  test('empty term candidates', () => {
    const result = normalizedBordaScoreTermCandidates({});
    expect(result).toStrictEqual([]);
  });
});

describe('sumTermCandidatePairCollection', () => {
  test('pseudo-oracle', () => {
    const arbScoredTermCandidatePairCollection = fc.array(
      fc.array(arbScoredTermCandidatePairFixture)
    );
    fc.assert(
      fc.property(
        arbScoredTermCandidatePairCollection,
        (scoredTermCandidatePairCollection) => {
          const expected = {};
          const iLen = scoredTermCandidatePairCollection.length;
          for (let i = 0; i < iLen; i += 1) {
            const jLen = scoredTermCandidatePairCollection[i].length;
            for (let j = 0; j < jLen; j += 1) {
              const { term, candidate, score } =
                scoredTermCandidatePairCollection[i][j];
              if (!Object.hasOwn(expected, term)) {
                Object.defineProperty(expected, term, {
                  value: {},
                  writable: true,
                  enumerable: true,
                  configurable: true,
                });
              }
              if (!Object.hasOwn(expected[term], candidate)) {
                Object.defineProperty(expected[term], candidate, {
                  value: 0,
                  writable: true,
                  enumerable: true,
                  configurable: true,
                });
              }
              expected[term][candidate] += score;
            }
          }
          const result = sumTermCandidatePairCollection(
            scoredTermCandidatePairCollection
          );
          expect(expected).toStrictEqual(result);
        }
      )
    );
  });

  test('sums identical term-candidate pairs across collection', () => {
    const scoredTermCandidatePairCollection = [
      [
        { term: 'canada', candidate: 'Canada', score: 1 },
        { term: 'canada', candidate: 'CAN', score: 0.5 },
      ],
      [
        { term: 'canada', candidate: 'Canada', score: 0.75 },
        { term: 'canada', candidate: 'CAN', score: 1 },
      ],
    ];
    const result = sumTermCandidatePairCollection(
      scoredTermCandidatePairCollection
    );
    expect(result).toStrictEqual({
      canada: {
        Canada: 1.75,
        CAN: 1.5,
      },
    });
  });

  test('keeps scores separate for different candidates', () => {
    const scoredTermCandidatePairCollection = [
      [
        { term: 'canada', candidate: 'Canada', score: 1 },
        { term: 'canada', candidate: 'CAN', score: 0.5 },
      ],
    ];
    const result = sumTermCandidatePairCollection(
      scoredTermCandidatePairCollection
    );
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
        CAN: 0.5,
      },
    });
  });

  test('keeps scores separate for different terms', () => {
    const scoredTermCandidatePairCollection = [
      [
        { term: 'canada', candidate: 'North America', score: 1 },
        { term: 'usa', candidate: 'North America', score: 0.5 },
      ],
    ];
    const result = sumTermCandidatePairCollection(
      scoredTermCandidatePairCollection
    );
    expect(result).toStrictEqual({
      canada: {
        'North America': 1,
      },
      usa: {
        'North America': 0.5,
      },
    });
  });

  test('handles terms appearing in only some inner arrays', () => {
    const scoredTermCandidatePairCollection = [
      [{ term: 'canada', candidate: 'Canada', score: 1 }],
      [{ term: 'usa', candidate: 'United States', score: 1 }],
    ];
    const result = sumTermCandidatePairCollection(
      scoredTermCandidatePairCollection
    );
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
      },
      usa: {
        'United States': 1,
      },
    });
  });

  test('returns an empty object for empty collection', () => {
    const result = sumTermCandidatePairCollection([]);
    expect(result).toStrictEqual({});
  });

  test('ignores empty individual inner arrays', () => {
    const scoredTermCandidatePairCollection = [
      [],
      [{ term: 'canada', candidate: 'Canada', score: 1 }],
      [],
    ];
    const result = sumTermCandidatePairCollection(
      scoredTermCandidatePairCollection
    );
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
      },
    });
  });
});

describe('countTermCandidatePairCollection', () => {
  test('pseudo-oracle', () => {
    const arbScoredTermCandidatePairCollection = fc.array(
      fc.array(arbScoredTermCandidatePairFixture)
    );
    fc.assert(
      fc.property(
        arbScoredTermCandidatePairCollection,
        (scoredTermCandidatePairCollection) => {
          const expected = {};
          const iLen = scoredTermCandidatePairCollection.length;
          for (let i = 0; i < iLen; i += 1) {
            const jLen = scoredTermCandidatePairCollection[i].length;
            for (let j = 0; j < jLen; j += 1) {
              const { term, candidate } =
                scoredTermCandidatePairCollection[i][j];
              if (!Object.hasOwn(expected, term)) {
                Object.defineProperty(expected, term, {
                  value: {},
                  writable: true,
                  enumerable: true,
                  configurable: true,
                });
              }
              if (!Object.hasOwn(expected[term], candidate)) {
                Object.defineProperty(expected[term], candidate, {
                  value: 0,
                  writable: true,
                  enumerable: true,
                  configurable: true,
                });
              }
              expected[term][candidate] += 1;
            }
          }
          const result = countTermCandidatePairCollection(
            scoredTermCandidatePairCollection
          );
          expect(expected).toStrictEqual(result);
        }
      )
    );
  });

  test('counts identical term-candidate pairs across collection', () => {
    const scoredTermCandidatePairCollection = [
      [
        { term: 'canada', candidate: 'Canada', score: 1 },
        { term: 'canada', candidate: 'CAN', score: 0.5 },
      ],
      [
        { term: 'canada', candidate: 'Canada', score: 0.75 },
        { term: 'canada', candidate: 'CAN', score: 1 },
      ],
    ];
    const result = countTermCandidatePairCollection(
      scoredTermCandidatePairCollection
    );
    expect(result).toStrictEqual({
      canada: {
        Canada: 2,
        CAN: 2,
      },
    });
  });

  test('keeps counts separate for different candidates', () => {
    const scoredTermCandidatePairCollection = [
      [
        { term: 'canada', candidate: 'Canada', score: 1 },
        { term: 'canada', candidate: 'CAN', score: 0.5 },
      ],
    ];
    const result = countTermCandidatePairCollection(
      scoredTermCandidatePairCollection
    );
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
        CAN: 1,
      },
    });
  });

  test('keeps counts separate for different terms', () => {
    const scoredTermCandidatePairCollection = [
      [
        { term: 'canada', candidate: 'North America', score: 1 },
        { term: 'usa', candidate: 'North America', score: 0.5 },
      ],
    ];
    const result = countTermCandidatePairCollection(
      scoredTermCandidatePairCollection
    );
    expect(result).toStrictEqual({
      canada: {
        'North America': 1,
      },
      usa: {
        'North America': 1,
      },
    });
  });

  test('handles terms appearing in only some inner arrays', () => {
    const scoredTermCandidatePairCollection = [
      [{ term: 'canada', candidate: 'Canada', score: 1 }],
      [{ term: 'usa', candidate: 'United States', score: 1 }],
    ];
    const result = countTermCandidatePairCollection(
      scoredTermCandidatePairCollection
    );
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
      },
      usa: {
        'United States': 1,
      },
    });
  });

  test('returns an empty object for empty collection', () => {
    const result = countTermCandidatePairCollection([]);
    expect(result).toStrictEqual({});
  });

  test('ignores empty individual inner arrays', () => {
    const scoredTermCandidatePairCollection = [
      [],
      [{ term: 'canada', candidate: 'Canada', score: 1 }],
      [],
    ];
    const result = countTermCandidatePairCollection(
      scoredTermCandidatePairCollection
    );
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
      },
    });
  });
});

describe('averageTermCandidatePairCollection', () => {
  test('pseudo-oracle', () => {
    const arbScoredTermCandidatePairCollection = fc.array(
      fc.array(arbScoredTermCandidatePairFixture)
    );
    fc.assert(
      fc.property(
        arbScoredTermCandidatePairCollection,
        (scoredTermCandidatePairCollection) => {
          const collected = {};
          const iLen = scoredTermCandidatePairCollection.length;
          for (let i = 0; i < iLen; i += 1) {
            const jLen = scoredTermCandidatePairCollection[i].length;
            for (let j = 0; j < jLen; j += 1) {
              const { term, candidate, score } =
                scoredTermCandidatePairCollection[i][j];
              if (!Object.hasOwn(collected, term)) {
                Object.defineProperty(collected, term, {
                  value: {},
                  writable: true,
                  enumerable: true,
                  configurable: true,
                });
              }
              if (!Object.hasOwn(collected[term], candidate)) {
                Object.defineProperty(collected[term], candidate, {
                  value: [],
                  writable: true,
                  enumerable: true,
                  configurable: true,
                });
              }
              collected[term][candidate].push(score);
            }
          }
          const expected = {};
          const terms = Object.keys(collected);
          for (let i = 0; i < terms.length; i += 1) {
            const term = terms[i];
            Object.defineProperty(expected, term, {
              value: {},
              writable: true,
              enumerable: true,
              configurable: true,
            });
            const candidates = Object.keys(collected[term]);
            for (let j = 0; j < candidates.length; j += 1) {
              const candidate = candidates[j];
              const scores = collected[term][candidate];
              let sum = 0;
              for (let k = 0; k < scores.length; k += 1) {
                sum += scores[k];
              }
              Object.defineProperty(expected[term], candidate, {
                value: sum / scores.length,
                writable: true,
                enumerable: true,
                configurable: true,
              });
            }
          }
          const result = averageTermCandidatePairCollection(
            scoredTermCandidatePairCollection
          );
          expect(expected).toStrictEqual(result);
        }
      )
    );
  });

  test('averages for identical term-candidate pairs across collection', () => {
    const scoredTermCandidatePairCollection = [
      [
        { term: 'canada', candidate: 'Canada', score: 1 },
        { term: 'canada', candidate: 'CAN', score: 0.5 },
      ],
      [
        { term: 'canada', candidate: 'Canada', score: 0.75 },
        { term: 'canada', candidate: 'CAN', score: 1 },
      ],
    ];
    const result = averageTermCandidatePairCollection(
      scoredTermCandidatePairCollection
    );
    expect(result).toStrictEqual({
      canada: {
        Canada: 0.875,
        CAN: 0.75,
      },
    });
  });

  test('keeps averages separate for different candidates', () => {
    const scoredTermCandidatePairCollection = [
      [
        { term: 'canada', candidate: 'Canada', score: 1 },
        { term: 'canada', candidate: 'CAN', score: 0.5 },
      ],
    ];
    const result = averageTermCandidatePairCollection(
      scoredTermCandidatePairCollection
    );
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
        CAN: 0.5,
      },
    });
  });

  test('keeps averages separate for different terms', () => {
    const scoredTermCandidateOutputs = [
      [
        { term: 'canada', candidate: 'North America', score: 1 },
        { term: 'usa', candidate: 'North America', score: 0.5 },
      ],
    ];
    const result = averageTermCandidatePairCollection(
      scoredTermCandidateOutputs
    );
    expect(result).toStrictEqual({
      canada: {
        'North America': 1,
      },
      usa: {
        'North America': 0.5,
      },
    });
  });

  test('handles terms appearing in only some inner arrays', () => {
    const scoredTermCandidatePairCollection = [
      [{ term: 'canada', candidate: 'Canada', score: 0.75 }],
      [{ term: 'usa', candidate: 'United States', score: 1 }],
    ];
    const result = averageTermCandidatePairCollection(
      scoredTermCandidatePairCollection
    );
    expect(result).toStrictEqual({
      canada: {
        Canada: 0.75,
      },
      usa: {
        'United States': 1,
      },
    });
  });

  test('returns an empty object for empty collection', () => {
    const result = averageTermCandidatePairCollection([]);
    expect(result).toStrictEqual({});
  });

  test('ignores empty individual inner arrays', () => {
    const scoredTermCandidatePairCollection = [
      [],
      [{ term: 'canada', candidate: 'Canada', score: 0.75 }],
      [],
    ];
    const result = averageTermCandidatePairCollection(
      scoredTermCandidatePairCollection
    );
    expect(result).toStrictEqual({
      canada: {
        Canada: 0.75,
      },
    });
  });
});

describe('rankTermCandidateScores', () => {
  test('ranks candidates by descending score', () => {
    const termCandidateScores = {
      canada: {
        Canada: 2,
        CAN: 1,
        Canadian: 1.5,
      },
    };
    const result = rankTermCandidateScores(termCandidateScores, 3);
    expect(result).toStrictEqual({
      canada: ['Canada', 'Canadian', 'CAN'],
    });
  });

  test('ranks candidates independently for each term', () => {
    const termCandidateScores = {
      canada: {
        Canada: 2,
        CAN: 1,
      },
      usa: {
        USA: 1,
        'United States': 2,
      },
    };
    const result = rankTermCandidateScores(termCandidateScores, 2);
    expect(result).toStrictEqual({
      canada: ['Canada', 'CAN'],
      usa: ['United States', 'USA'],
    });
  });

  test('returns only the topN candidates per term', () => {
    const termCandidateScores = {
      canada: {
        Canada: 3,
        CAN: 2,
        Canadian: 1,
      },
    };
    const result = rankTermCandidateScores(termCandidateScores, 2);
    expect(result).toStrictEqual({
      canada: ['Canada', 'CAN'],
    });
  });

  test('breaks equal-score ties lexicographically before applying topN', () => {
    const termCandidateScores = {
      canada: {
        Canada: 2,
        Canadian: 1,
        CAN: 1,
      },
    };
    const result = rankTermCandidateScores(termCandidateScores, 2);
    expect(result).toStrictEqual({
      canada: ['Canada', 'CAN'],
    });
  });

  test('returns all candidates when fewer than topN are available', () => {
    const termCandidateScores = {
      canada: {
        Canada: 2,
        CAN: 1,
      },
    };
    const result = rankTermCandidateScores(termCandidateScores, 5);
    expect(result).toStrictEqual({
      canada: ['Canada', 'CAN'],
    });
  });

  test('returns empty candidate lists when topN is 0', () => {
    const termCandidateScores = {
      canada: {
        Canada: 2,
        CAN: 1,
      },
      usa: {
        'United States': 1,
      },
    };
    const result = rankTermCandidateScores(termCandidateScores, 0);
    expect(result).toStrictEqual({
      canada: [],
      usa: [],
    });
  });

  test('handles empty input', () => {
    const result = rankTermCandidateScores({}, 3);
    expect(result).toStrictEqual({});
  });
});

describe('groupCandidateScoresByMargin', () => {
  test('Pseudo-oracle', () => {
    const arbCandidateScores = fc.dictionary(
      fc.string(),
      fc.float({
        min: -1,
        max: 1,
        noNaN: true,
      })
    );
    const arbMargin = fc.float({
      min: 0,
      max: 2,
      noNaN: true,
    });
    fc.assert(
      fc.property(arbCandidateScores, arbMargin, (candidateScores, margin) => {
        const sortedCandidateScores = Object.entries(candidateScores).sort(
          ([, scoreA], [, scoreB]) => scoreB - scoreA
        );
        const expected = [];
        let group = [];
        const effectiveMargin = margin + Number.EPSILON;
        for (let i = 0; i < sortedCandidateScores.length; i += 1) {
          const candidateScore = sortedCandidateScores[i];
          if (group.length === 0) {
            group.push(candidateScore);
          } else {
            const groupLeader = group[0];
            if (groupLeader[1] - candidateScore[1] > effectiveMargin) {
              expected.push(group);
              group = [candidateScore];
            } else {
              group.push(candidateScore);
            }
          }
        }
        if (group.length > 0) {
          expected.push(group);
        }
        const result = groupCandidateScoresByMargin(candidateScores, margin);
        expect(expected).toStrictEqual(result);
      })
    );
  });

  test('groups candidate scores within margin', () => {
    const candidateScores = {
      apple: 0.95,
      apples: 0.92,
      pear: 0.8,
      pears: 0.78,
    };
    expect(groupCandidateScoresByMargin(candidateScores, 0.05)).toStrictEqual([
      [
        ['apple', 0.95],
        ['apples', 0.92],
      ],
      [
        ['pear', 0.8],
        ['pears', 0.78],
      ],
    ]);
  });

  test('includes candidate scores exactly at margin', () => {
    const candidateScores = {
      apple: 0.9,
      apples: 0.8,
    };

    expect(groupCandidateScoresByMargin(candidateScores, 0.1)).toStrictEqual([
      [
        ['apple', 0.9],
        ['apples', 0.8],
      ],
    ]);
  });

  test('groups based on highest score in group', () => {
    const candidateScores = {
      a: 1.0,
      b: 0.95,
      c: 0.9,
    };
    expect(groupCandidateScoresByMargin(candidateScores, 0.05)).toStrictEqual([
      [
        ['a', 1.0],
        ['b', 0.95],
      ],
      [['c', 0.9]],
    ]);
  });

  test('handles empty candidate scores', () => {
    expect(groupCandidateScoresByMargin({}, 0.1)).toStrictEqual([]);
  });
});

describe('rankTermCandidateScoresByMargin', () => {
  test('groups within margin and sorts lexicographically', () => {
    const termCandidateScores = {
      apple: {
        b: 0.95,
        a: 0.96,
        c: 0.94,
      },
    };
    expect(
      rankTermCandidateScoresByMargin(termCandidateScores, 0.02, 10)
    ).toStrictEqual({
      apple: ['a', 'b', 'c'],
    });
  });

  test('keeps candidates outside margin in score order', () => {
    const termCandidateScores = {
      apple: {
        b: 0.9,
        a: 0.8,
        c: 0.7,
      },
    };
    expect(
      rankTermCandidateScoresByMargin(termCandidateScores, 0.05, 10)
    ).toStrictEqual({
      apple: ['b', 'a', 'c'],
    });
  });

  test('ranks candidate scores independently for each term', () => {
    const termCandidateScores = {
      apple: {
        b: 0.95,
        a: 0.96,
      },
      pear: {
        d: 0.8,
        c: 0.81,
      },
    };
    expect(
      rankTermCandidateScoresByMargin(termCandidateScores, 0.02, 10)
    ).toStrictEqual({
      apple: ['a', 'b'],
      pear: ['c', 'd'],
    });
  });

  test('truncates candidates to topN after flattening groups', () => {
    const termCandidateScores = {
      apple: {
        a: 0.95,
        b: 0.94,
        c: 0.93,
        d: 0.92,
      },
    };
    expect(
      rankTermCandidateScoresByMargin(termCandidateScores, 0.05, 2)
    ).toStrictEqual({
      apple: ['a', 'b'],
    });
  });

  test('works when all scores are equal', () => {
    const termCandidateScores = {
      apple: {
        b: 0.5,
        a: 0.5,
        c: 0.5,
      },
    };
    expect(
      rankTermCandidateScoresByMargin(termCandidateScores, 0.1, 10)
    ).toStrictEqual({
      apple: ['a', 'b', 'c'],
    });
  });

  test('returns fewer than topN if fewer candidates are available', () => {
    const termCandidateScores = {
      apple: {
        a: 0.9,
        b: 0.85,
      },
    };
    expect(
      rankTermCandidateScoresByMargin(termCandidateScores, 0.1, 5)
    ).toStrictEqual({
      apple: ['a', 'b'],
    });
  });

  test('returns empty candidate arrays when topN is 0', () => {
    const termCandidateScores = {
      apple: {
        a: 0.9,
        b: 0.8,
      },
    };
    expect(
      rankTermCandidateScoresByMargin(termCandidateScores, 0.1, 0)
    ).toStrictEqual({
      apple: [],
    });
  });

  test('handles empty input', () => {
    expect(rankTermCandidateScoresByMargin({}, 0.1, 5)).toStrictEqual({});
  });
});
