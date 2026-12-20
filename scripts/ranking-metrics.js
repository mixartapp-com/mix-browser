// Метрики качества ранжирования для бенчмарка поиска.
// Чистые функции, покрыты tests/ranking-metrics.test.js.
function firstRelevantRank(resultUrls, relevant) {
  const set = new Set(relevant || []);
  for (let i = 0; i < (resultUrls || []).length; i++) {
    if (set.has(resultUrls[i])) return i + 1;
  }
  return 0;
}

function reciprocalRank(resultUrls, relevant) {
  const rank = firstRelevantRank(resultUrls, relevant);
  return rank ? 1 / rank : 0;
}

function recallAtK(resultUrls, relevant, k = 10) {
  const rel = relevant || [];
  if (!rel.length) return 0;
  const top = new Set((resultUrls || []).slice(0, k));
  return rel.filter((u) => top.has(u)).length / rel.length;
}

function mean(values) {
  const list = values || [];
  if (!list.length) return 0;
  return list.reduce((sum, v) => sum + v, 0) / list.length;
}

function latencyStats(values) {
  const list = (values || []).slice().sort((a, b) => a - b);
  if (!list.length) return { min: 0, median: 0, p95: 0, max: 0 };
  const mid = list.length / 2;
  const median = list.length % 2 ? list[Math.floor(mid)] : (list[mid - 1] + list[mid]) / 2;
  const p95 = list[Math.min(list.length - 1, Math.floor(0.95 * list.length))];
  return { min: list[0], median, p95, max: list[list.length - 1] };
}

module.exports = { firstRelevantRank, reciprocalRank, recallAtK, mean, latencyStats };
