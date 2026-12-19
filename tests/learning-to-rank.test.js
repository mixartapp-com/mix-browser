const test = require('node:test');
const assert = require('node:assert/strict');
const {
  FEATURES, extractFeatures, predict, isValidModel, trainLogistic, rankWithModel, computeCtr,
} = require('../search-engine/learning-to-rank');

test('ltr: feature extraction from a ranked result', () => {
  const f = extractFeatures({ url: 'https://a.test', score: 1.23456, pageRank: 0.5, domainAuthority: 0.2, freshness: 0.8, regionMatch: false, allTermsFound: true }, { 'https://a.test': 0.33 });
  assert.equal(f.length, FEATURES.length);
  assert.equal(f[0], 1.2346);
  assert.equal(f[4], 0.33);
  assert.equal(f[5], 0);
  assert.equal(f[6], 1);
  assert.deepEqual(extractFeatures(null), new Array(FEATURES.length).fill(0));
});

test('ltr: logistic training learns a separable signal', () => {
  // Признак 0 (bm25) высокий у позитивов, низкий у негативов.
  const samples = [];
  for (let i = 0; i < 30; i++) samples.push({ features: [5 + (i % 3), 0, 0, 0, 0, 1, 1], label: 1 });
  for (let i = 0; i < 30; i++) samples.push({ features: [0.1 * (i % 3), 0, 0, 0, 0, 0, 0], label: 0 });
  const model = trainLogistic(samples, { epochs: 300, lr: 0.5 });
  assert.equal(isValidModel(model), true);
  assert.equal(model.type, 'mix-ltr-linear');
  assert.equal(model.meta.samples, 60);
  assert.equal(model.meta.positives, 30);
  assert.ok(model.weights[0] > 0, 'positive weight for the separating feature');
  assert.ok(predict(model, [5, 0, 0, 0, 0, 1, 1]) > 0.8);
  assert.ok(predict(model, [0, 0, 0, 0, 0, 0, 0]) < 0.2);
});

test('ltr: training with junk input returns null and model validation is strict', () => {
  assert.equal(trainLogistic([]), null);
  assert.equal(trainLogistic(null), null);
  assert.equal(trainLogistic([{ features: [1], label: 2 }]), null);
  assert.equal(isValidModel(null), false);
  assert.equal(isValidModel({ weights: [1, 2], bias: 0 }), false);
  assert.equal(isValidModel({ weights: new Array(FEATURES.length).fill(0), bias: 0 }), true);
  assert.equal(predict(null, [1, 2, 3, 4, 5, 6, 7]), 0.5);
});

test('ltr: rankWithModel reorders by learned score, stable on ties, passthrough without model', () => {
  const model = { type: 'mix-ltr-linear', version: 1, features: FEATURES.slice(), weights: [1, 0, 0, 0, 0, 0, 0], bias: -2, meta: {} };
  const results = [
    { url: 'low', score: 0.5 },
    { url: 'high', score: 4 },
    { url: 'mid', score: 2 },
  ];
  const ranked = rankWithModel(results, model, {});
  assert.deepEqual(ranked.map((r) => r.url), ['high', 'mid', 'low']);
  assert.ok(ranked[0].ltrScore > ranked[2].ltrScore);
  const same = rankWithModel(results, null, {});
  assert.deepEqual(same.map((r) => r.url), ['low', 'high', 'mid']);
  assert.deepEqual(rankWithModel(null, model), []);
});

test('ltr: computeCtr smooths click counts per url', () => {
  const ctr = computeCtr([{ url: 'https://a.test' }, { url: 'https://a.test' }, { url: 'https://b.test' }, { url: '' }, null], 10);
  assert.equal(ctr['https://a.test'], 0.1667);
  assert.equal(ctr['https://b.test'], 0.0909);
  assert.equal(Object.keys(ctr).length, 2);
  assert.deepEqual(computeCtr(null), {});
});
