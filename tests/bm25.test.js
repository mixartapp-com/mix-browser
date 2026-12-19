const test = require('node:test');
const assert = require('node:assert/strict');
const { bm25Score } = require('../search-engine/indexer');

test('bm25: higher term frequency scores higher', () => {
  const a = bm25Score(1, 3, 10, 100, 100);
  const b = bm25Score(5, 3, 10, 100, 100);
  assert.ok(b > a);
});

test('bm25: rarer term has higher idf', () => {
  const rare = bm25Score(2, 1, 100, 100, 100);
  const common = bm25Score(2, 50, 100, 100, 100);
  assert.ok(rare > common);
});

test('bm25: long document is penalized', () => {
  const short = bm25Score(2, 5, 100, 50, 100);
  const long = bm25Score(2, 5, 100, 400, 100);
  assert.ok(short > long);
});

test('bm25: degenerate inputs return 0', () => {
  assert.equal(bm25Score(0, 5, 100, 100, 100), 0);
  assert.equal(bm25Score(2, 0, 100, 100, 100), 0);
  assert.equal(bm25Score(2, 5, 0, 100, 100), 0);
});
