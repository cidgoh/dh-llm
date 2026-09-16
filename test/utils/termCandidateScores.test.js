import fc from 'fast-check';
import { arbScoredTermCandidatePairFixture } from '../fixtures/sharedFixtures.js';
import {
  averageTermCandidateScores,
  countTermCandidateScores,
  sumTermCandidateScores,
} from '../../src/utils/termCandidateScores.js';

describe('sumTermCandidateScores', () => {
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
          const result = sumTermCandidateScores(scoredTermCandidateOutputs);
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
    const result = sumTermCandidateScores(scoredTermCandidateOutputs);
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
    const result = sumTermCandidateScores(scoredTermCandidateOutputs);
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
    const result = sumTermCandidateScores(scoredTermCandidateOutputs);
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
    const result = sumTermCandidateScores(scoredTermCandidateOutputs);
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
    const result = sumTermCandidateScores([]);
    expect(result).toStrictEqual({});
  });

  test('ignores empty individual outputs', () => {
    const scoredTermCandidateOutputs = [
      [],
      [{ term: 'canada', candidate: 'Canada', score: 1 }],
      [],
    ];
    const result = sumTermCandidateScores(scoredTermCandidateOutputs);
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
