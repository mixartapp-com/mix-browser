const test = require('node:test');
const assert = require('node:assert/strict');
const { firstRelevantRank, reciprocalRank, recallAtK, mean, latencyStats } = require('../scripts/ranking-metrics');

test('ranking-metrics: first relevant rank is 1-based, 0 when absent', () => {
  assert.equal(firstRelevantRank(['a', 'b', 'c'], ['c']), 3);
  assert.equal(firstRelevantRank(['a', 'b'], ['z']), 0);
  assert.equal(firstRelevantRank([], ['a']), 0);
});

test('ranking-metrics: reciprocal rank', () => {
  assert.equal(reciprocalRank(['a', 'b', 'c'], ['c']), 1 / 3);
  assert.equal(reciprocalRank(['a'], ['z']), 0);
});

test('ranking-metrics: recall at k', () => {
  assert.equal(recallAtK(['a', 'b', 'c'], ['a', 'c'], 2), 0.5);
  assert.equal(recallAtK(['a', 'b', 'c'], ['a', 'c'], 3), 1);
  assert.equal(recallAtK([], ['a']), 0);
});

test('ranking-metrics: mean and latency percentiles', () => {
  assert.equal(mean([1, 2, 3]), 2);
  assert.equal(mean([]), 0);
  const s = latencyStats([30, 10, 20, 40]);
  assert.equal(s.min, 10);
  assert.equal(s.median, 25);
  assert.equal(s.max, 40);
  assert.ok(s.p95 >= 30);
});
