// Менеджер поисковых движков (Brave-стиль): встроенные движки + пользовательские
// шаблоны с {query}. Общий модуль: require в main/тестах, window.MIX_SEARCH_ENGINES
// в оболочке.

const MAX_CUSTOM = 20;

const BUILTIN = [
  { id: 'mix', name: 'MIX Search', template: '', local: true },
  { id: 'brave', name: 'Brave Search', template: 'https://search.brave.com/search?q={query}' },
  { id: 'ddg', name: 'DuckDuckGo', template: 'https://duckduckgo.com/?q={query}' },
  { id: 'yandex', name: 'Яндекс', template: 'https://yandex.ru/search/?text={query}' },
  { id: 'google', name: 'Google', template: 'https://www.google.com/search?q={query}' },
  { id: 'bing', name: 'Bing', template: 'https://www.bing.com/search?q={query}' },
  { id: 'wikipedia', name: 'Википедия', template: 'https://ru.wikipedia.org/w/index.php?search={query}' },
];

function isValidTemplate(t) {
  const s = String(t || '');
  if (!/\{query\}/.test(s)) return false;
  try {
    const u = new URL(s.replace(/\{query\}/g, 'x'));
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

// Пользовательские движки: данные могут прийти из старой версии или синхронизации.
function normalizeCustom(list) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    if (out.length >= MAX_CUSTOM) break;
    if (!raw || typeof raw !== 'object') continue;
    const id = String(raw.id || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
    const name = String(raw.name || '').trim().slice(0, 60);
    const template = String(raw.template || '').trim().slice(0, 500);
    if (!id || !name || !isValidTemplate(template)) continue;
    if (seen.has(id) || BUILTIN.some((b) => b.id === id)) continue;
    seen.add(id);
    out.push({ id, name, template });
  }
  return out;
}

function allEngines(custom) {
  return BUILTIN.map((e) => ({ ...e })).concat(normalizeCustom(custom));
}

function resolveEngine(custom, id) {
  const all = allEngines(custom);
  return all.find((e) => e.id === id) || all[0];
}

function mixTemplate(mixBase) {
  const base = String(mixBase || '').trim().replace(/\/+$/, '');
  return (base || 'https://suruuk.ru') + '/?q={query}';
}

// Итоговый шаблон движка: у MIX адрес берётся из настроек сервера поиска.
function templateFor(engine, mixBase) {
  if (engine && engine.id !== 'mix' && engine.template) return engine.template;
  return mixTemplate(mixBase);
}

function buildSearchUrl(engine, query, mixBase) {
  return templateFor(engine, mixBase).replace(/\{query\}/g, encodeURIComponent(String(query == null ? '' : query)));
}

const searchEnginesApi = { MAX_CUSTOM, BUILTIN, isValidTemplate, normalizeCustom, allEngines, resolveEngine, mixTemplate, templateFor, buildSearchUrl };
if (typeof module !== 'undefined' && module.exports) module.exports = searchEnginesApi;
if (typeof window !== 'undefined') window.MIX_SEARCH_ENGINES = searchEnginesApi;
