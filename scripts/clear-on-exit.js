'use strict';

// Гранулярная очистка при выходе: категории и выполнение.
// normalizeClearOnExit: отсутствующие ключи берутся из DEFAULT_CATEGORIES
// (все true) — так старый clearOnExit без категорий сохраняет прежнее
// поведение (чистилось всё), а UI всегда присылает полный объект.

const CATEGORIES = ['cookies', 'cache', 'siteData', 'history', 'searchHistory', 'session'];

const DEFAULT_CATEGORIES = {
  cookies: true,
  cache: true,
  siteData: true,
  history: true,
  searchHistory: true,
  session: true,
};

function normalizeClearOnExit(input) {
  const out = { ...DEFAULT_CATEGORIES };
  if (input && typeof input === 'object') {
    for (const key of CATEGORIES) {
      if (typeof input[key] === 'boolean') out[key] = input[key];
    }
  }
  return out;
}

function hasAnySelection(categories) {
  const cats = normalizeClearOnExit(categories);
  return CATEGORIES.some((key) => cats[key]);
}

// Storage-типы для session.clearStorageData. В default (shell) сессии
// localStorage/sessionStorage не трогаем: там живут настройки самой
// оболочки (вкладки, масштаб). В гостевых сессиях чистим и их.
function storagesFor(categories, isDefaultSession) {
  const cats = normalizeClearOnExit(categories);
  const out = [];
  if (cats.cookies) out.push('cookies');
  if (cats.cache) out.push('cache', 'shadercache', 'cachestorage', 'serviceworkers');
  if (cats.siteData) {
    out.push('indexdb');
    if (!isDefaultSession) out.push('localstorage', 'sessionstorage');
  }
  return out;
}

// Выполняет очистку по выбранным категориям. Колбэки clearHistory/
// clearSearchHistory/clearSession инъектируются из main (тестируемо).
async function performClearOnExit(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const cats = normalizeClearOnExit(o.categories);
  const cleared = [];
  const seen = new Set();
  for (const ses of o.sessions || []) {
    if (!ses || seen.has(ses)) continue;
    seen.add(ses);
    const storages = storagesFor(cats, ses === o.defaultSession);
    if (storages.length && typeof ses.clearStorageData === 'function') {
      try { await ses.clearStorageData({ storages }); } catch { /* ignore */ }
    }
    if (cats.cache && typeof ses.clearCache === 'function') {
      try { await ses.clearCache(); } catch { /* ignore */ }
    }
  }
  if (cats.cookies) cleared.push('cookies');
  if (cats.cache) cleared.push('cache');
  if (cats.siteData) cleared.push('site-data');
  if (cats.history && typeof o.clearHistory === 'function') {
    try { o.clearHistory(); } catch { /* ignore */ }
    cleared.push('history');
  }
  if (cats.searchHistory && typeof o.clearSearchHistory === 'function') {
    try { o.clearSearchHistory(); } catch { /* ignore */ }
    cleared.push('search-history');
  }
  if (cats.session && typeof o.clearSession === 'function') {
    try { o.clearSession(); } catch { /* ignore */ }
    cleared.push('session');
  }
  return { cleared, categories: cats };
}

module.exports = {
  CATEGORIES,
  DEFAULT_CATEGORIES,
  normalizeClearOnExit,
  hasAnySelection,
  storagesFor,
  performClearOnExit,
};
