import fc from 'fast-check';
import { arbScoredTermCandidatePairFixture } from '../fixtures/sharedFixtures.js';
import {
  averageTermCandidateScores,
  countTermCandidateScores,
  normalizedBordaScoreTermCandidates,
  rankTermCandidateScores,
  sumTermCandidateOutputs,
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

describe('sumTermCandidateOutputs', () => {
  test('pseudo-oracle', () => {
    const arbScoredTermCandidateOutputs = fc.array(
      fc.array(arbScoredTermCandidatePairFixture)
    );
    fc.assert(
      fc.property(
        arbScoredTermCandidateOutputs,
        (scoredTermCandidateOutputs) => {
          const expected = {};
          for (let i = 0; i < scoredTermCandidateOutputs.length; i += 1) {
            for (let j = 0; j < scoredTermCandidateOutputs[i].length; j += 1) {
              const { term, candidate, score } =
                scoredTermCandidateOutputs[i][j];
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
          const result = sumTermCandidateOutputs(scoredTermCandidateOutputs);
          expect(expected).toStrictEqual(result);
        }
      )
    );
  });

  test('sums scores for identical term-candidate pairs across outputs', () => {
    const scoredTermCandidateOutputs = [
      [
        { term: 'canada', candidate: 'Canada', score: 1 },
        { term: 'canada', candidate: 'CAN', score: 0.5 },
      ],
      [
        { term: 'canada', candidate: 'Canada', score: 0.75 },
        { term: 'canada', candidate: 'CAN', score: 1 },
      ],
    ];
    const result = sumTermCandidateOutputs(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        Canada: 1.75,
        CAN: 1.5,
      },
    });
  });

  test('keeps scores separate for different candidates', () => {
    const scoredTermCandidateOutputs = [
      [
        { term: 'canada', candidate: 'Canada', score: 1 },
        { term: 'canada', candidate: 'CAN', score: 0.5 },
      ],
    ];
    const result = sumTermCandidateOutputs(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
        CAN: 0.5,
      },
    });
  });

  test('keeps scores separate for different terms', () => {
    const scoredTermCandidateOutputs = [
      [
        { term: 'canada', candidate: 'North America', score: 1 },
        { term: 'usa', candidate: 'North America', score: 0.5 },
      ],
    ];
    const result = sumTermCandidateOutputs(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        'North America': 1,
      },
      usa: {
        'North America': 0.5,
      },
    });
  });

  test('handles terms appearing in only some outputs', () => {
    const scoredTermCandidateOutputs = [
      [{ term: 'canada', candidate: 'Canada', score: 1 }],
      [{ term: 'usa', candidate: 'United States', score: 1 }],
    ];
    const result = sumTermCandidateOutputs(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
      },
      usa: {
        'United States': 1,
      },
    });
  });

  test('returns an empty object for empty outputs', () => {
    const result = sumTermCandidateOutputs([]);
    expect(result).toStrictEqual({});
  });

  test('ignores empty individual outputs', () => {
    const scoredTermCandidateOutputs = [
      [],
      [{ term: 'canada', candidate: 'Canada', score: 1 }],
      [],
    ];
    const result = sumTermCandidateOutputs(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
      },
    });
  });
});

describe('countTermCandidateScores', () => {
  test('pseudo-oracle', () => {
    const arbScoredTermCandidateOutputs = fc.array(
      fc.array(arbScoredTermCandidatePairFixture)
    );
    fc.assert(
      fc.property(
        arbScoredTermCandidateOutputs,
        (scoredTermCandidateOutputs) => {
          const expected = {};
          for (let i = 0; i < scoredTermCandidateOutputs.length; i += 1) {
            for (let j = 0; j < scoredTermCandidateOutputs[i].length; j += 1) {
              const { term, candidate } = scoredTermCandidateOutputs[i][j];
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
          const result = countTermCandidateScores(scoredTermCandidateOutputs);
          expect(expected).toStrictEqual(result);
        }
      )
    );
  });

  test('counts identical term-candidate pairs across outputs', () => {
    const scoredTermCandidateOutputs = [
      [
        { term: 'canada', candidate: 'Canada', score: 1 },
        { term: 'canada', candidate: 'CAN', score: 0.5 },
      ],
      [
        { term: 'canada', candidate: 'Canada', score: 0.75 },
        { term: 'canada', candidate: 'CAN', score: 1 },
      ],
    ];
    const result = countTermCandidateScores(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        Canada: 2,
        CAN: 2,
      },
    });
  });

  test('keeps counts separate for different candidates', () => {
    const scoredTermCandidateOutputs = [
      [
        { term: 'canada', candidate: 'Canada', score: 1 },
        { term: 'canada', candidate: 'CAN', score: 0.5 },
      ],
    ];
    const result = countTermCandidateScores(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
        CAN: 1,
      },
    });
  });

  test('keeps counts separate for different terms', () => {
    const scoredTermCandidateOutputs = [
      [
        { term: 'canada', candidate: 'North America', score: 1 },
        { term: 'usa', candidate: 'North America', score: 0.5 },
      ],
    ];
    const result = countTermCandidateScores(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        'North America': 1,
      },
      usa: {
        'North America': 1,
      },
    });
  });

  test('handles terms appearing in only some outputs', () => {
    const scoredTermCandidateOutputs = [
      [{ term: 'canada', candidate: 'Canada', score: 1 }],
      [{ term: 'usa', candidate: 'United States', score: 1 }],
    ];
    const result = countTermCandidateScores(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
      },
      usa: {
        'United States': 1,
      },
    });
  });

  test('returns an empty object for empty outputs', () => {
    const result = countTermCandidateScores([]);
    expect(result).toStrictEqual({});
  });

  test('ignores empty individual outputs', () => {
    const scoredTermCandidateOutputs = [
      [],
      [{ term: 'canada', candidate: 'Canada', score: 1 }],
      [],
    ];
    const result = countTermCandidateScores(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        Canada: 1,
      },
    });
  });
});

describe('averageTermCandidateScores', () => {
  test('pseudo-oracle', () => {
    const arbScoredTermCandidateOutputs = fc.array(
      fc.array(arbScoredTermCandidatePairFixture)
    );
    fc.assert(
      fc.property(
        arbScoredTermCandidateOutputs,
        (scoredTermCandidateOutputs) => {
          const collected = {};
          for (let i = 0; i < scoredTermCandidateOutputs.length; i += 1) {
            for (let j = 0; j < scoredTermCandidateOutputs[i].length; j += 1) {
              const { term, candidate, score } =
                scoredTermCandidateOutputs[i][j];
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
          const result = averageTermCandidateScores(scoredTermCandidateOutputs);
          expect(expected).toStrictEqual(result);
        }
      )
    );
  });

  test('averages for identical term-candidate pairs across outputs', () => {
    const scoredTermCandidateOutputs = [
      [
        { term: 'canada', candidate: 'Canada', score: 1 },
        { term: 'canada', candidate: 'CAN', score: 0.5 },
      ],
      [
        { term: 'canada', candidate: 'Canada', score: 0.75 },
        { term: 'canada', candidate: 'CAN', score: 1 },
      ],
    ];
    const result = averageTermCandidateScores(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        Canada: 0.875,
        CAN: 0.75,
      },
    });
  });

  test('keeps averages separate for different candidates', () => {
    const scoredTermCandidateOutputs = [
      [
        { term: 'canada', candidate: 'Canada', score: 1 },
        { term: 'canada', candidate: 'CAN', score: 0.5 },
      ],
    ];
    const result = averageTermCandidateScores(scoredTermCandidateOutputs);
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
    const result = averageTermCandidateScores(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        'North America': 1,
      },
      usa: {
        'North America': 0.5,
      },
    });
  });

  test('handles terms appearing in only some outputs', () => {
    const scoredTermCandidateOutputs = [
      [{ term: 'canada', candidate: 'Canada', score: 0.75 }],
      [{ term: 'usa', candidate: 'United States', score: 1 }],
    ];
    const result = averageTermCandidateScores(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        Canada: 0.75,
      },
      usa: {
        'United States': 1,
      },
    });
  });

  test('returns an empty object for empty outputs', () => {
    const result = averageTermCandidateScores([]);
    expect(result).toStrictEqual({});
  });

  test('ignores empty individual outputs', () => {
    const scoredTermCandidateOutputs = [
      [],
      [{ term: 'canada', candidate: 'Canada', score: 0.75 }],
      [],
    ];
    const result = averageTermCandidateScores(scoredTermCandidateOutputs);
    expect(result).toStrictEqual({
      canada: {
        Canada: 0.75,
      },
    });
  });
});

describe('rankTermCandidateScores', () => {
  test('ranks candidates by descending score', () => {
    const aggregatedTermCandidateScores = {
      canada: {
        Canada: 2,
        CAN: 1,
        Canadian: 1.5,
      },
    };
    const result = rankTermCandidateScores(aggregatedTermCandidateScores, 3);
    expect(result).toStrictEqual({
      canada: ['Canada', 'Canadian', 'CAN'],
    });
  });

  test('ranks candidates independently for each term', () => {
    const aggregatedTermCandidateScores = {
      canada: {
        Canada: 2,
        CAN: 1,
      },
      usa: {
        USA: 1,
        'United States': 2,
      },
    };
    const result = rankTermCandidateScores(aggregatedTermCandidateScores, 2);
    expect(result).toStrictEqual({
      canada: ['Canada', 'CAN'],
      usa: ['United States', 'USA'],
    });
  });

  test('returns only the topN candidates per term', () => {
    const aggregatedTermCandidateScores = {
      canada: {
        Canada: 3,
        CAN: 2,
        Canadian: 1,
      },
    };
    const result = rankTermCandidateScores(aggregatedTermCandidateScores, 2);
    expect(result).toStrictEqual({
      canada: ['Canada', 'CAN'],
    });
  });

  test('breaks equal-score ties lexicographically before applying topN', () => {
    const aggregatedTermCandidateScores = {
      canada: {
        Canada: 2,
        Canadian: 1,
        CAN: 1,
      },
    };
    const result = rankTermCandidateScores(aggregatedTermCandidateScores, 2);
    expect(result).toStrictEqual({
      canada: ['Canada', 'CAN'],
    });
  });

  test('returns all candidates when fewer than topN are available', () => {
    const aggregatedTermCandidateScores = {
      canada: {
        Canada: 2,
        CAN: 1,
      },
    };
    const result = rankTermCandidateScores(aggregatedTermCandidateScores, 5);
    expect(result).toStrictEqual({
      canada: ['Canada', 'CAN'],
    });
  });

  test('returns empty candidate lists when topN is 0', () => {
    const aggregatedTermCandidateScores = {
      canada: {
        Canada: 2,
        CAN: 1,
      },
      usa: {
        'United States': 1,
      },
    };
    const result = rankTermCandidateScores(aggregatedTermCandidateScores, 0);
    expect(result).toStrictEqual({
      canada: [],
      usa: [],
    });
  });

  test('returns an empty object for empty aggregated scores', () => {
    const result = rankTermCandidateScores({}, 3);
    expect(result).toStrictEqual({});
  });
});
