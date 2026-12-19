// MIX Search — обучение ранжированию (learning to rank) на неявной обратной связи.
// Собираем клики по выдаче (SERP-снимок + кликнутый URL), обучаем логистическую
// модель SGD, применяем её к выдаче, если модель есть. Чистые функции:
// без fs/сети — тесты в tests/learning-to-rank.test.js.
//
// Политика данных: никаких IP/идентификаторов — только запрос, URL и признаки
// выдачи. Без обученной модели ранжирование остаётся прежним эвристическим.

const FEATURES = ['bm25', 'pagerank', 'domainAuthority', 'freshness', 'ctr', 'regionMatch', 'allTerms'];

function round(v, n = 4) {
  const f = Math.pow(10, n);
  return Math.round((Number(v) || 0) * f) / f;
}

// Вектор признаков из результата выдачи (как его отдаёт rankResults).
function extractFeatures(r, ctr) {
  if (!r || typeof r !== 'object') return [0, 0, 0, 0, 0, 0, 0];
  return [
    round(r.score),
    round(r.pageRank),
    round(r.domainAuthority),
    round(r.freshness),
    round((ctr && ctr[r.url]) || 0),
    r.regionMatch === false ? 0 : 1,
    r.allTermsFound ? 1 : 0,
  ];
}

function sigmoid(z) {
  if (z >= 0) return 1 / (1 + Math.exp(-z));
  const e = Math.exp(z);
  return e / (1 + e);
}

function dot(w, x, bias) {
  let z = bias || 0;
  for (let i = 0; i < w.length; i++) z += (w[i] || 0) * (x[i] || 0);
  return z;
}

function predict(model, features) {
  if (!isValidModel(model) || !Array.isArray(features)) return 0.5;
  return sigmoid(dot(model.weights, features, model.bias));
}

function isValidModel(m) {
  return !!(m && Array.isArray(m.weights) && m.weights.length === FEATURES.length
    && m.weights.every((w) => Number.isFinite(w)) && Number.isFinite(m.bias));
}

// Логистическая регрессия с L2, масштабирование признаков по максимуму колонки
// (иначе bm25 в десятках подавит булевы признаки). Возвращает модель с
// исходными (обратно масштабированными) весами.
function trainLogistic(samples, opts = {}) {
  const data = (samples || []).filter((s) => s && Array.isArray(s.features) && s.features.length === FEATURES.length && (s.label === 0 || s.label === 1));
  if (!data.length) return null;
  const epochs = Math.max(1, Number(opts.epochs) || 200);
  const lr = Number(opts.lr) || 0.1;
  const l2 = opts.l2 !== undefined ? Number(opts.l2) : 1e-4;

  const scale = new Array(FEATURES.length).fill(0);
  for (const s of data) {
    for (let i = 0; i < FEATURES.length; i++) scale[i] = Math.max(scale[i], Math.abs(s.features[i] || 0));
  }
  const norm = (x) => x.map((v, i) => (scale[i] > 0 ? (v || 0) / scale[i] : 0));

  const weights = new Array(FEATURES.length).fill(0);
  let bias = 0;
  let loss = 0;
  const xs = data.map((s) => ({ x: norm(s.features), y: s.label }));
  for (let epoch = 0; epoch < epochs; epoch++) {
    loss = 0;
    for (const { x, y } of xs) {
      const p = sigmoid(dot(weights, x, bias));
      const err = p - y;
      loss += -(y * Math.log(Math.max(p, 1e-9)) + (1 - y) * Math.log(Math.max(1 - p, 1e-9)));
      for (let i = 0; i < weights.length; i++) weights[i] -= lr * (err * x[i] + l2 * weights[i]);
      bias -= lr * err;
    }
    loss /= xs.length;
  }
  // Обратно в исходные единицы, чтобы модель применялась к сырым признакам.
  const rawWeights = weights.map((w, i) => (scale[i] > 0 ? w / scale[i] : 0));
  return {
    type: 'mix-ltr-linear',
    version: 1,
    features: FEATURES.slice(),
    weights: rawWeights.map((w) => round(w, 6)),
    bias: round(bias, 6),
    meta: { trainedAt: Date.now(), samples: xs.length, positives: xs.filter((s) => s.y === 1).length, epochs, loss: round(loss, 5) },
  };
}

// Переранжирование выдачи моделью; без валидной модели возвращает вход как есть.
function rankWithModel(results, model, ctr) {
  if (!Array.isArray(results) || !isValidModel(model)) return results || [];
  return results
    .map((r, i) => ({ r, i, p: predict(model, extractFeatures(r, ctr)) }))
    .sort((a, b) => (b.p - a.p) || (a.i - b.i))
    .map((x) => ({ ...x.r, ltrScore: round(x.p, 4) }));
}

// Сглаженный CTR по кликам: clicks / (clicks + K) → 0..1, без знаменателя показов.
function computeCtr(clicks, k = 10) {
  const out = {};
  for (const c of clicks || []) {
    const url = String((c && c.url) || '');
    if (!url) continue;
    out[url] = (out[url] || 0) + 1;
  }
  for (const url of Object.keys(out)) out[url] = round(out[url] / (out[url] + Math.max(1, Number(k) || 10)), 4);
  return out;
}

module.exports = { FEATURES, extractFeatures, sigmoid, predict, isValidModel, trainLogistic, rankWithModel, computeCtr };
