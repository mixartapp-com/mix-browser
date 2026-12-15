// Движок фильтрации рекламы/трекеров в стиле Brave Shields на базе списков
// Adblock Plus (EasyList / EasyPrivacy). Чистые функции: парсинг, компиляция,
// матчинг и косметические селекторы — покрыты tests/filter-lists.test.js.
//
// Поддерживается консервативное подмножество синтаксиса ABP:
//   ||domain^ / ||domain/path      — блокировка по домену (с путём)
//   @@||domain^                   — исключение
//   domain##selector / ##selector  — скрытие элементов (косметика)
//   domain#@#selector             — исключение косметики
// Правила с $опциями, регулярками, '*' и '|' отбрасываются: лучше пропустить
// правило, чем ложно заблокировать полезный ресурс.

const MAX_HOST_RULES = 200000;
const MAX_SUBSTRING_RULES = 2000;

function suffixList(host) {
  const h = String(host || '').toLowerCase().replace(/\.$/, '');
  if (!h) return [];
  const parts = h.split('.');
  const out = [];
  for (let i = 0; i < parts.length - 1; i++) out.push(parts.slice(i).join('.'));
  return out;
}

function parseHostRule(rest) {
  // rest: 'ads.example.com^' или 'ads.example.com/banner/*' (после '||')
  const m = String(rest).match(/^([a-z0-9.-]+)(.*)$/i);
  if (!m) return null;
  const host = m[1].toLowerCase().replace(/\.$/, '');
  if (!host || host.length < 3 || !host.includes('.') || host.includes('*')) return null;
  let tail = m[2] || '';
  let rulePath = '';
  if (tail.startsWith('/')) {
    rulePath = tail.replace(/\^+$/, '');
    if (rulePath.includes('*') || rulePath.includes('$')) return null;
  } else if (tail && !/^\^+$/.test(tail)) {
    return null; // неподдерживаемый хвост
  }
  return { host, path: rulePath.toLowerCase() };
}

function parseNetworkRule(line) {
  let rule = String(line || '').trim();
  const exception = rule.startsWith('@@');
  if (exception) rule = rule.slice(2);
  if (!rule || rule.startsWith('/') || rule.includes('$')) return null;
  let parsed = null;
  if (rule.startsWith('||')) {
    parsed = parseHostRule(rule.slice(2));
    if (parsed) parsed.kind = 'host';
  } else if (rule.startsWith('|') || rule.includes('*') || rule.includes('|')) {
    return null;
  } else if (!rule.includes('^') && rule.length >= 6 && /^[a-z0-9._/-]+$/i.test(rule)) {
    parsed = { kind: 'substr', value: rule.toLowerCase() };
  }
  if (!parsed) return null;
  parsed.exception = exception;
  return parsed;
}

function addToMap(map, key, value) {
  let list = map.get(key);
  if (!list) { list = []; map.set(key, list); }
  if (list.length < 5000) list.push(value);
}

function parseCosmetic(line) {
  const m = line.match(/#(@|\?)?#/);
  if (!m) return null;
  const idx = m.index;
  const sep = m[0];
  if (sep === '#?#') return null; // расширенное процедурное скрытие не поддерживаем
  const domainPart = line.slice(0, idx).trim();
  const selector = line.slice(idx + sep.length).trim();
  if (!selector || /[{}]/.test(selector)) return null;
  const exception = sep === '#@#';
  const domains = domainPart
    ? domainPart.split(',').map((d) => d.trim().toLowerCase().replace(/^~/, '').replace(/\.$/, '')).filter(Boolean)
    : [];
  const negated = new Set(domainPart.split(',').map((d) => d.trim()).filter((d) => d.startsWith('~')).map((d) => d.slice(1).toLowerCase()));
  return { selector, domains, negated, exception };
}

function createCompiled() {
  return {
    blockHosts: new Map(),
    exceptHosts: new Map(),
    blockSubstr: [],
    exceptSubstr: [],
    cosmetic: {
      generic: [],
      genericExcept: [],
      byDomain: new Map(),
      exceptByDomain: new Map(),
    },
    stats: { hostRules: 0, substrRules: 0, exceptRules: 0, cosmeticRules: 0, skipped: 0 },
  };
}

function parseInto(compiled, text) {
  const lines = String(text || '').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('!') || line.startsWith('[')) continue;
    if (line.includes('##') || line.includes('#@#') || line.includes('#?#')) {
      const c = parseCosmetic(line);
      if (!c) { compiled.stats.skipped++; continue; }
      compiled.stats.cosmeticRules++;
      if (!c.domains.length) {
        (c.exception ? compiled.cosmetic.genericExcept : compiled.cosmetic.generic).push(c.selector);
        continue;
      }
      for (const d of c.domains) {
        if (c.negated.has(d)) continue;
        if (c.exception) addToMap(compiled.cosmetic.exceptByDomain, d, c.selector);
        else addToMap(compiled.cosmetic.byDomain, d, c.selector);
      }
      continue;
    }
    const r = parseNetworkRule(line);
    if (!r) { compiled.stats.skipped++; continue; }
    if (r.kind === 'host') {
      if (r.exception) { addToMap(compiled.exceptHosts, r.host, r.path); compiled.stats.exceptRules++; }
      else if (compiled.stats.hostRules < MAX_HOST_RULES) { addToMap(compiled.blockHosts, r.host, r.path); compiled.stats.hostRules++; }
    } else if (r.kind === 'substr') {
      const target = r.exception ? compiled.exceptSubstr : compiled.blockSubstr;
      if (target.length < MAX_SUBSTRING_RULES) { target.push(r.value); if (r.exception) compiled.stats.exceptRules++; else compiled.stats.substrRules++; }
    }
  }
  return compiled;
}

function parseText(text) {
  return parseInto(createCompiled(), text);
}

// logshim: '1' счётчик для e2e-проверки количества правил
function compile(lists) {
  const compiled = createCompiled();
  for (const text of lists || []) parseInto(compiled, text);
  return compiled;
}

function hostMapMatches(map, host, pathAndQuery) {
  for (const suffix of suffixList(host)) {
    const paths = map.get(suffix);
    if (!paths) continue;
    for (const p of paths) {
      if (!p || pathAndQuery.startsWith(p)) return true;
    }
  }
  return false;
}

// Возвращает true, если URL нужно заблокировать по скомпилированному списку.
function matches(compiled, url) {
  if (!compiled) return false;
  let u;
  try { u = new URL(String(url)); } catch { return false; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  const host = u.hostname.toLowerCase();
  const pathAndQuery = (u.pathname + u.search).toLowerCase();
  if (hostMapMatches(compiled.exceptHosts, host, pathAndQuery)) return false;
  const fullLower = u.href.toLowerCase();
  for (const s of compiled.exceptSubstr) if (fullLower.includes(s)) return false;
  if (hostMapMatches(compiled.blockHosts, host, pathAndQuery)) return true;
  for (const s of compiled.blockSubstr) if (fullLower.includes(s)) return true;
  return false;
}

// CSS скрытия элементов для страницы: общие селекторы минус исключения домена,
// плюс доменные правила для хоста и его родителей. Ограничиваем размер.
function cosmeticCss(compiled, url, maxChars = 180000) {
  const cosmetic = compiled && compiled.cosmetic;
  if (!cosmetic) return '';
  let host = '';
  try { host = new URL(String(url)).hostname.toLowerCase(); } catch { return ''; }
  const suffixes = suffixList(host);
  const except = new Set();
  for (const s of suffixes) {
    const list = cosmetic.exceptByDomain.get(s);
    if (list) for (const sel of list) except.add(sel);
  }
  const selectors = new Set();
  for (const sel of cosmetic.generic) {
    if (!except.has(sel)) selectors.add(sel);
  }
  for (const s of suffixes) {
    const list = cosmetic.byDomain.get(s);
    if (list) for (const sel of list) if (!except.has(sel)) selectors.add(sel);
  }
  if (!selectors.size) return '';
  let css = '';
  for (const sel of selectors) {
    const chunk = sel + ' { display: none !important; }\n';
    if (css.length + chunk.length > maxChars) break;
    css += chunk;
  }
  return css;
}

// Пользовательские фильтры (ABP-синтаксис, как в uBlock/Brave): нормализуем
// текст, режем размер, выкидываем пустые строки-комментарии не трогаем.
const MAX_USER_FILTERS_CHARS = 200000;
function normalizeUserFilters(text) {
  const s = String(text == null ? '' : text);
  if (!s) return '';
  const lines = s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return lines.join('\n').slice(0, MAX_USER_FILTERS_CHARS);
}

// --- Посайтовые настройки щита (хранятся в config.shields по origin) ---
const SHIELD_DEFAULTS = {
  adBlock: true,
  trackerBlock: true,
  cookieMode: 'default', // default | allow | block3p | blockall
  scripts: true,
  httpsUpgrade: true,
  fingerprint: true,
  aggressive: false,
};
const COOKIE_MODES = ['default', 'allow', 'block3p', 'blockall'];

function normalizeShieldEntry(entry) {
  const out = {};
  if (!entry || typeof entry !== 'object') return out;
  for (const key of ['adBlock', 'trackerBlock', 'scripts', 'httpsUpgrade', 'fingerprint', 'aggressive']) {
    if (typeof entry[key] === 'boolean') out[key] = entry[key];
  }
  if (COOKIE_MODES.includes(entry.cookieMode)) out.cookieMode = entry.cookieMode;
  return out;
}

function normalizeShields(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let n = 0;
  for (const [origin, entry] of Object.entries(raw)) {
    if (n >= 500) break;
    let key = '';
    try { const u = new URL(origin); if (u.protocol === 'http:' || u.protocol === 'https:') key = u.origin; } catch { /* skip */ }
    if (!key) continue;
    const norm = normalizeShieldEntry(entry);
    if (Object.keys(norm).length) { out[key] = norm; n++; }
  }
  return out;
}

// Итоговые значения для сайта: посайтовое перекрывает глобальные тумблеры.
function effectiveShield(globalCfg, shields, origin) {
  const g = globalCfg || {};
  const site = (shields && shields[origin]) || {};
  const cookieGlobal = g.noCookies === true ? 'blockall' : (g.blockThirdPartyCookies === true ? 'block3p' : 'allow');
  return {
    adBlock: site.adBlock !== undefined ? site.adBlock : g.adBlockEnabled !== false,
    trackerBlock: site.trackerBlock !== undefined ? site.trackerBlock : g.trackerBlockEnabled !== false,
    cookieMode: site.cookieMode && site.cookieMode !== 'default' ? site.cookieMode : cookieGlobal,
    cookieModeSite: site.cookieMode || 'default',
    scripts: site.scripts !== undefined ? site.scripts : g.blockScripts === true,
    httpsUpgrade: site.httpsUpgrade !== undefined ? site.httpsUpgrade : g.forceHttps !== false,
    fingerprint: site.fingerprint !== undefined ? site.fingerprint : true,
    aggressive: site.aggressive !== undefined ? site.aggressive : g.aggressiveMode === true,
  };
}

module.exports = {
  parseText, compile, matches, cosmeticCss, suffixList,
  normalizeShields, normalizeShieldEntry, effectiveShield, normalizeUserFilters,
  SHIELD_DEFAULTS, COOKIE_MODES, MAX_USER_FILTERS_CHARS,
};
