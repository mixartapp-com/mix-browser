// Агрегат статистики щита (Brave-стиль «сколько заблокировано / сэкономлено»).
// Общий модуль: require в main и тестах, window.MIX_PRIVACY_STATS на стартовой
// странице. Хранится в userData/privacy-stats.json, пишется с задержкой.

const MAX_HOSTS = 500;

// Оценка экономии на один заблокированный запрос: средний вес рекламного/
// трекерного ресурса и время его загрузки. Это прикидка (как и у Brave),
// а не измерение.
const BYTES_PER_REQUEST = 45 * 1024;
const MS_PER_REQUEST = 80;

function num(v) {
  v = Number(v);
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

function emptyTotals() {
  return { ads: 0, trackers: 0, cookies: 0, scripts: 0, savedBytes: 0, savedMs: 0, byHost: {}, since: Date.now() };
}

const SUM_KEYS = ['ads', 'trackers', 'cookies', 'scripts', 'savedBytes', 'savedMs'];

// Приводит произвольные данные (файл со старой версии, битый JSON) к Totals.
function sanitizeTotals(raw) {
  const out = emptyTotals();
  if (!raw || typeof raw !== 'object') return out;
  for (const k of SUM_KEYS) out[k] = num(raw[k]);
  out.since = num(raw.since) || Date.now();
  if (raw.byHost && typeof raw.byHost === 'object') {
    let count = 0;
    for (const [host, n] of Object.entries(raw.byHost)) {
      if (count >= MAX_HOSTS) break;
      const h = String(host || '').toLowerCase().slice(0, 253);
      const v = num(n);
      if (h && v) { out.byHost[h] = v; count++; }
    }
  }
  return out;
}

function mergeTotals(prev, delta) {
  const base = sanitizeTotals(prev);
  const d = sanitizeTotals(delta);
  const out = { ...base, byHost: { ...base.byHost } };
  for (const k of SUM_KEYS) out[k] = base[k] + d[k];
  for (const [host, n] of Object.entries(d.byHost)) {
    if (out.byHost[host] !== undefined || Object.keys(out.byHost).length < MAX_HOSTS) {
      out.byHost[host] = (out.byHost[host] || 0) + n;
    }
  }
  out.since = base.since;
  return out;
}

// Экономия по числу заблокированных ресурсов (куки трафик не экономят).
function estimateSaved(counts) {
  const c = counts || {};
  const n = num(c.ads) + num(c.trackers) + num(c.scripts);
  return { bytes: n * BYTES_PER_REQUEST, ms: n * MS_PER_REQUEST };
}

function formatBytes(n, lang) {
  n = num(n);
  const ru = lang !== 'en';
  const units = ru ? ['Б', 'КБ', 'МБ', 'ГБ'] : ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  const s = i === 0 ? String(v) : v.toFixed(v >= 100 ? 0 : 1).replace('.', ru ? ',' : '.');
  return s + ' ' + units[i];
}

function formatSavedTime(ms, lang) {
  ms = num(ms);
  const ru = lang !== 'en';
  const min = Math.round(ms / 60000);
  if (min < 60) return ru ? min + ' мин' : min + ' min';
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!m) return ru ? h + ' ч' : h + ' h';
  return ru ? h + ' ч ' + m + ' мин' : h + ' h ' + m + ' min';
}

const privacyStatsApi = { MAX_HOSTS, emptyTotals, sanitizeTotals, mergeTotals, estimateSaved, formatBytes, formatSavedTime };
if (typeof module !== 'undefined' && module.exports) module.exports = privacyStatsApi;
if (typeof window !== 'undefined') window.MIX_PRIVACY_STATS = privacyStatsApi;
