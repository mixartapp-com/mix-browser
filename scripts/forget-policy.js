// «Забыть сайт»: очистка данных origin при уходе с него или закрытии последней
// вкладки сайта (Brave-стиль). Общий модуль: require в main/тестах,
// window.MIX_FORGET в оболочке.

const MAX_SITES = 200;

function normalizeOrigin(v) {
  try {
    const u = new URL(String(v || ''));
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.origin;
  } catch {
    return '';
  }
}

function normalizeSites(raw) {
  const out = {};
  let count = 0;
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw)) {
    if (count >= MAX_SITES) break;
    const o = normalizeOrigin(k);
    if (!o || !v) continue;
    out[o] = true;
    count++;
  }
  return out;
}

// Решение: посайтовая отметка важнее глобального переключателя.
function shouldForget({ globalOn, sites, origin } = {}) {
  const o = normalizeOrigin(origin);
  if (!o) return false;
  const map = normalizeSites(sites);
  if (map[o] !== undefined) return map[o] === true;
  return globalOn === true;
}

const forgetApi = { MAX_SITES, normalizeOrigin, normalizeSites, shouldForget };
if (typeof module !== 'undefined' && module.exports) module.exports = forgetApi;
if (typeof window !== 'undefined') window.MIX_FORGET = forgetApi;
