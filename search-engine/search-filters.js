'use strict';

// Фильтры основной выдачи: период (дата), тип файла, сайт.
// Операторы в запросе: site:example.com, filetype:pdf (вырезаются из запроса
// до токенизации, иначе попадают в поисковые термы).

const PERIOD_MS = {
  day: 86400000,
  week: 7 * 86400000,
  month: 30 * 86400000,
  year: 365 * 86400000,
};

function cleanSite(value) {
  const site = String(value == null ? '' : value).trim().toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0].split(':')[0].trim();
  if (!site || site.length > 253 || /\s/.test(site)) return '';
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(site) || site.includes('..')) return '';
  return site;
}

function cleanFiletype(value) {
  const ext = String(value == null ? '' : value).trim().toLowerCase().replace(/^\./, '');
  return /^[a-z0-9]{1,10}$/.test(ext) ? ext : '';
}

function parseDateMs(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    // Секунды (10 цифр) → миллисекунды; миллисекунды оставляем как есть.
    return value > 0 && value < 100000000000 ? Math.round(value * 1000) : Math.round(value);
  }
  const text = String(value).trim();
  if (/^\d+$/.test(text)) {
    const n = Number(text);
    return n < 100000000000 ? n * 1000 : n;
  }
  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? null : parsed;
}

// Извлекает site:/filetype: операторы из запроса. Возвращает очищенный запрос.
function extractOperators(query) {
  const raw = String(query || '');
  let site = '';
  let filetype = '';
  const cleaned = raw.replace(/(?:^|\s)(site|filetype|ext):([^\s]+)/gi, (m, op, val) => {
    if (op.toLowerCase() === 'site') site = cleanSite(val);
    else filetype = cleanFiletype(val);
    return ' ';
  });
  return { query: cleaned.replace(/\s+/g, ' ').trim(), site, filetype };
}

function normalizeFilters(raw, now = Date.now()) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const site = cleanSite(src.site);
  const filetype = cleanFiletype(src.filetype);
  let dateFrom = parseDateMs(src.dateFrom);
  let dateTo = parseDateMs(src.dateTo);
  const period = PERIOD_MS[src.period] ? src.period : '';
  if (period && dateFrom === null) dateFrom = now - PERIOD_MS[period];
  if (dateFrom !== null && dateTo !== null && dateFrom > dateTo) {
    const tmp = dateFrom; dateFrom = dateTo; dateTo = tmp;
  }
  return { site, filetype, period, dateFrom, dateTo };
}

function hasFilters(filters) {
  const f = filters || {};
  return !!(f.site || f.filetype || f.dateFrom !== null && f.dateFrom !== undefined || f.dateTo !== null && f.dateTo !== undefined);
}

// Ключ фильтров для кэшей (стабильная строка; пусто = без фильтров).
function filterKey(filters) {
  const f = normalizeFilters(filters);
  if (!hasFilters(f)) return '';
  return [f.site, f.filetype, f.dateFrom || '', f.dateTo || ''].join('|');
}

function resultHost(result) {
  if (!result) return '';
  if (result.domain) return String(result.domain).toLowerCase().replace(/^www\./, '');
  try { return new URL(result.url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
}

function resultDateMs(result, pagesMap) {
  if (!result) return 0;
  const direct = Number(result.crawled_at || result.crawledAt || result.published_at || result.publishedAt || result.dateMs || 0);
  if (direct > 0) return direct;
  if (typeof result.date === 'number' && result.date > 0) return result.date;
  if (typeof result.date === 'string' && result.date) {
    const parsed = Date.parse(result.date);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const page = pagesMap && result.url ? pagesMap[result.url] : null;
  const fromPage = page ? Number(page.crawled_at || page.crawledAt || page.published_at || 0) : 0;
  return fromPage > 0 ? fromPage : 0;
}

function matchesFilters(result, filters, pagesMap) {
  const f = filters || {};
  if (f.site) {
    const host = resultHost(result);
    if (!host || (host !== f.site && !host.endsWith('.' + f.site))) return false;
  }
  if (f.filetype) {
    let pathname = '';
    try { pathname = new URL(result && result.url).pathname.toLowerCase(); }
    catch { pathname = String((result && result.url) || '').split('?')[0].split('#')[0].toLowerCase(); }
    if (!pathname.endsWith('.' + f.filetype)) return false;
  }
  if (f.dateFrom !== null && f.dateFrom !== undefined || f.dateTo !== null && f.dateTo !== undefined) {
    const d = resultDateMs(result, pagesMap);
    if (!d) return false;
    if (f.dateFrom !== null && f.dateFrom !== undefined && d < f.dateFrom) return false;
    if (f.dateTo !== null && f.dateTo !== undefined && d > f.dateTo) return false;
  }
  return true;
}

function applyResultFilters(results, filters, pagesMap) {
  const f = normalizeFilters(filters);
  if (!hasFilters(f)) return Array.isArray(results) ? results : [];
  return (Array.isArray(results) ? results : []).filter((r) => matchesFilters(r, f, pagesMap));
}

module.exports = {
  PERIOD_MS,
  cleanSite,
  cleanFiletype,
  parseDateMs,
  extractOperators,
  normalizeFilters,
  hasFilters,
  filterKey,
  resultHost,
  resultDateMs,
  matchesFilters,
  applyResultFilters,
};
