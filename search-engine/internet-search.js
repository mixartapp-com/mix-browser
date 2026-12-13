/**
 * MIX Search — Internet Search Module (v3)
 * Максимально широкий поиск: любой тип запроса, множество источников
 *
 * Поддерживаемые запросы:
 * - Русский текст ("гитхаб", "как сделать сайт", "яндекс")
 * - Английский текст ("python", "machine learning", "browser")
 * - Смешанные ("настройка python")
 * - Фразы с кавычками, минусами, + знаками
 * - Множественные слова
 *
 * Источники (все параллельно):
 * - DuckDuckGo Instant Answer API + Related + Answer
 * - Wikipedia RU + EN
 * - Brave Search HTML
 * - Yandex Search HTML
 * - Google Search (скрейпинг)
 * - Seznam Search (скрейпинг, для русского языка)
 * - 123RF Search (скрейпинг, для изображений)
 *
 * Дополнительно:
 * - Retry с Exponential Backoff
 * - Health Monitoring (Circuit Breaker)
 * - Smart merging по URL
 * - Source Weight Ranking
 */

const https = require('node:https');
const http = require('node:http');
const { URL } = require('node:url');
const config = require('./config');
const { upsertPage, indexPage, getAllPages } = require('./database');
const safeSearch = require('./safe-search');
const { searchImages } = require('./image-search');
const security = require('./security-enhanced');

// Yandex Search API Key (хранится в переменной окружения)
const YANDEX_SEARCH_API_KEY = process.env.YANDEX_SEARCH_API_KEY || null;

// --- Конфигурация ---
const INTERNET_SEARCH_CONFIG = {
  DUCKDUCKGO_API: 'https://api.duckduckgo.com/',
  // Официальный Yandex Search API v2 — полная библиотека результатов (с ключом)
  YANDEX_SEARCH_API_URL: 'https://search-api.yandex.ru/v2/search',
  YANDEX_API_PAGE_SIZE: 40,  // max 40 по документации Yandex Search API v2
  YANDEX_API_MAX_PAGES: 10,  // × 40 = до 400 результатов из полной библиотеки
  YANDEX_SEARCH_API_KEY: YANDEX_SEARCH_API_KEY,
  BRAVE_SEARCH_URL: 'https://search.brave.com/search',
  YANDEX_SEARCH_URL: 'https://yandex.com/search/',
  SEZNAM_SEARCH_URL: 'https://search.seznam.cz/search',
  GOOGLE_SEARCH_URL: 'https://www.google.com/search',
  WIKIPEDIA_API_RU: 'https://ru.wikipedia.org/w/api.php',
  WIKIPEDIA_API_EN: 'https://en.wikipedia.org/w/api.php',
  TIMEOUT_MS: 15000,
  MAX_RESULTS: 20,
  MIN_DELAY_MS: 300,
  MAX_QUERY_LENGTH: 200,
  BLOCKED_DOMAINS: [
    'doubleclick.net', 'googlesyndication.com', 'googleadservices.com',
    'facebook.com', 'twitter.com', 'analytics.', 'tracking.',
  ],
  SOURCE_WEIGHTS: {
    'duckduckgo-instant': 2.8,
    'duckduckgo-answer': 3.2,
    'duckduckgo-related': 0.9,
    'wikipedia': 1.9,
    'brave': 1.2,
    'yandex': 1.4,
    'yandex-api': 3.0,
    'seznam': 1.1,
    'google': 1.5,
    'bing': 1.3,
  },
  RATE_LIMIT: { WINDOW_MS: 60000, MAX_REQUESTS: 25 },
  CACHE_TTL_MS: 5 * 60 * 1000,
};

// --- Парсинг запроса ---
function parseQuery(rawQuery) {
  if (typeof rawQuery !== 'string') return { terms: [], phrases: [], minus: [], plus: [], raw: '' };
  const raw = rawQuery.trim().substring(0, INTERNET_SEARCH_CONFIG.MAX_QUERY_LENGTH);
  
  // Извлекаем кавычкованные фразы
  const phrases = [];
  const phraseRegex = /"([^"]+)"/g;
  let match;
  while ((match = phraseRegex.exec(raw)) !== null) {
    if (match[1].length >= 2) phrases.push(match[1].toLowerCase());
  }
  const withoutPhrases = raw.replace(/"[^"]+"/g, ' ');
  
  // Разбиваем на слова
  const tokens = withoutPhrases.toLowerCase().replace(/['";\\]/g, '').split(/\s+/).filter(Boolean);
  
  const terms = tokens.filter(t => !t.startsWith('-') && !t.startsWith('+') && !phrases.includes(t));
  const minus = tokens.filter(t => t.startsWith('-')).map(t => t.substring(1));
  const plus = tokens.filter(t => t.startsWith('+')).map(t => t.substring(1));
  
  return { terms: [...phrases, ...terms], phrases, minus, plus, raw };
}

// --- Определение языка запроса ---
function detectLanguage(query) {
  const cyrillic = /[а-яё]/.test(query);
  const latin = /[a-z]/.test(query);
  if (cyrillic && latin) return 'mixed';
  if (cyrillic) return 'ru';
  if (latin) return 'en';
  return 'ru';
}

// --- Санитизация ---
function sanitizeInput(input) {
  if (typeof input !== 'string') return '';
  let clean = input
    .replace(/<[^>]*>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .replace(/['";\\]/g, '')
    .trim();
  if (clean.length > INTERNET_SEARCH_CONFIG.MAX_QUERY_LENGTH) {
    clean = clean.substring(0, INTERNET_SEARCH_CONFIG.MAX_QUERY_LENGTH);
  }
  return clean;
}

function sanitizeUrl(url) {
  // Используем продвинутый санитизер с SSRF-защитой (v3)
  const result = security.validateUrlV3(url, { checkDNS: false });
  if (!result.valid) {
    // Проверяем ещё и список blocked domains из конфига
    try {
      const parsed = new URL(url);
      const hostname = parsed.hostname.toLowerCase();
      for (const blocked of INTERNET_SEARCH_CONFIG.BLOCKED_DOMAINS) {
        if (hostname.includes(blocked)) return null;
      }
    } catch {}
    return null;
  }
  return result.url;
}

function sanitizeText(text) {
  if (typeof text !== 'string') return '';
  // Используем санитизер безопасности
  return security.sanitizeContent(text).substring(0, 500);
}

// --- Семантический сегментатор сниппетов ---
function extractSnippet(html, maxLength = 180) {
  let text = html.replace(/<[^>]*>/g, ' ');
  text = text.replace(/&amp;/g, '&')
             .replace(/&lt;/g, '<')
             .replace(/&gt;/g, '>')
             .replace(/&quot;/g, '"')
             .replace(/&#39;/g, "'")
             .replace(/&nbsp;/g, ' ');
  text = text.replace(/\s+/g, ' ').trim();
  if (text.length <= maxLength) return text;
  const truncated = text.substring(0, maxLength + 50);
  const lastSentence = truncated.match(/^(.*?[.!?]{1,3})/);
  if (lastSentence && lastSentence[1].length > 60) return lastSentence[1].trim();
  const words = text.substring(0, maxLength).split(' ');
  while (words.length > 1 && text.substring(0, words.join(' ').length + 1).length < maxLength) words.pop();
  return words.join(' ').substring(0, maxLength - 3) + '...';
}

// --- Health monitoring ---
const sourceHealth = {};

function isSourceHealthy(source) {
  const h = sourceHealth[source];
  if (!h) return true;
  return Date.now() > (h.backoffUntil || 0);
}

function reportSourceSuccess(source) {
  const h = sourceHealth[source] || (sourceHealth[source] = { failures: 0, lastSuccess: 0 });
  h.failures = 0;
  h.lastSuccess = Date.now();
  h.backoffUntil = 0;
}

function reportSourceFailure(source) {
  const h = sourceHealth[source] || (sourceHealth[source] = { failures: 0 });
  h.failures++;
  h.backoffUntil = Date.now() + Math.min(30000 * h.failures, 300000);
}

function getSourceHealth() {
  const result = {};
  for (const [source, h] of Object.entries(sourceHealth)) {
    result[source] = { failures: h.failures || 0, healthy: isSourceHealthy(source), backoffUntil: h.backoffUntil || 0 };
  }
  return result;
}

function getSearchHealth() {
  const sources = getSourceHealth();
  const unhealthy = Object.keys(sources).filter(s => !sources[s].healthy);
  return { overall: unhealthy.length === 0 ? 'healthy' : 'degraded', sources, timestamp: Date.now() };
}

// --- Rate limiting ---
let lastRequestTime = 0;
let requestCount = 0;
let requestWindowStart = Date.now();

function checkRateLimit() {
  const now = Date.now();
  if (now - requestWindowStart > 60000) { requestCount = 0; requestWindowStart = now; }
  if (requestCount >= 25) return false;
  requestCount++;
  return true;
}

async function waitForDelay() {
  const now = Date.now();
  const elapsed = now - lastRequestTime;
  if (elapsed < 300) await new Promise(r => setTimeout(r, 300 - elapsed));
  lastRequestTime = Date.now();
}

// --- HTTPS-запрос с retry ---
function secureRequest(url, options = {}) {
  const maxRetries = options.retries || 2;
  const timeout = options.timeout || 15000;
  const source = options.source || (url.split('/').slice(0,3).join('/'));

  // SSRF check v3 (DNS rebinding protection) - пропускаем для известных безопасных хостов
  if (!options.skipSSRF) {
    const ssrfCheck = security.validateUrlV3(url);
    if (!ssrfCheck.valid) {
      reportSourceFailure(source);
      return Promise.reject(new Error(ssrfCheck.error));
    }
  }

  // Timing attack protection
  const timingDelayMs = options.skipTiming ? 0 : security.timingDelay();

  return new Promise((resolve, reject) => {
    const attempt = (retryCount) => {
      // Добавляем случайную задержку перед каждым запросом
      const delay = timingDelayMs;
      if (delay > 0 && retryCount === 0) {
        setTimeout(() => doAttempt(retryCount), delay);
      } else {
        doAttempt(retryCount);
      }
    };

    const doAttempt = (retryCount) => {
      let parsed;
      try { parsed = new URL(url); } catch { return reject(new Error('Invalid URL')); }
      const isHttps = parsed.protocol === 'https:';
      const mod = isHttps ? https : http;
      const reqOpts = {
        hostname: parsed.hostname,
        port: parsed.port || (isHttps ? 443 : 80),
        path: parsed.pathname + parsed.search,
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
          'Accept-Encoding': 'identity',
          'DNT': '1',
          'Connection': 'close',
        },
        timeout: timeout + (retryCount * 3000),
      };
      const req = mod.request(reqOpts, (res) => {
        if (res.statusCode !== 200 && res.statusCode !== 202) {
          if ((res.statusCode >= 500 || res.statusCode === 429) && retryCount < maxRetries) {
            setTimeout(() => attempt(retryCount + 1), 1000 * (retryCount + 1));
            return;
          }
          reportSourceFailure(source);
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { data += chunk; if (data.length > 2*1024*1024) { req.destroy(); reject(new Error('too large')); } });
        res.on('end', () => {
          // Сканируем ответ на безопасность
          const scan = security.scanResponse(data, url);
          for (const warning of scan.warnings) {
            console.warn('[Security] Response warning:', warning.type, warning.url);
          }
          reportSourceSuccess(source);
          resolve({ status: res.statusCode, headers: res.headers, body: data, scan: scan });
        });
      });
      req.on('error', (err) => {
        if (retryCount < maxRetries) { setTimeout(() => attempt(retryCount + 1), 1000 * (retryCount + 1)); return; }
        reportSourceFailure(source);
        reject(err);
      });
      req.on('timeout', () => {
        req.destroy();
        if (retryCount < maxRetries) { setTimeout(() => attempt(retryCount + 1), 1000 * (retryCount + 1)); return; }
        reportSourceFailure(source);
        reject(new Error('timeout'));
      });
      req.end();
    };
    attempt(0);
  });
}

// --- 1. DuckDuckGo Instant Answer API ---
async function searchDuckDuckGoAPI(query) {
  const results = [];
  if (!isSourceHealthy('duckduckgo-api')) return results;
  try {
    const url = `${INTERNET_SEARCH_CONFIG.DUCKDUCKGO_API}?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
    const res = await secureRequest(url, { source: 'duckduckgo-api', skipTiming: true });
    const data = JSON.parse(res.body);

    if (data.Abstract && data.AbstractURL) {
      const safeUrl = sanitizeUrl(data.AbstractURL);
      if (safeUrl) {
        results.push({ url: safeUrl, title: sanitizeText(data.Heading || query), description: extractSnippet(data.Abstract, 200), domain: new URL(safeUrl).hostname, source: 'duckduckgo-instant', sourceWeight: INTERNET_SEARCH_CONFIG.SOURCE_WEIGHTS['duckduckgo-instant'] });
      }
    }
    if (data.Answer && data.AnswerType) {
      results.push({ url: `https://duckduckgo.com/?q=${encodeURIComponent(query)}`, title: `Ответ: ${extractSnippet(data.Answer, 150)}`, description: extractSnippet(data.Answer, 300), domain: 'duckduckgo.com', source: 'duckduckgo-answer', sourceWeight: INTERNET_SEARCH_CONFIG.SOURCE_WEIGHTS['duckduckgo-answer'] });
    }
    if (data.RelatedTopics && Array.isArray(data.RelatedTopics)) {
      for (const topic of data.RelatedTopics.slice(0, 12)) {
        if (topic.FirstURL && topic.Text) {
          const safeUrl = sanitizeUrl(topic.FirstURL);
          if (safeUrl) results.push({ url: safeUrl, title: sanitizeText(topic.Text.split(' - ')[0] || topic.Text, 100), description: extractSnippet(topic.Text, 180), domain: new URL(safeUrl).hostname, source: 'duckduckgo-related', sourceWeight: INTERNET_SEARCH_CONFIG.SOURCE_WEIGHTS['duckduckgo-related'] });
        }
        if (topic.Topics && Array.isArray(topic.Topics)) {
          for (const sub of topic.Topics.slice(0, 3)) {
            if (sub.FirstURL && sub.Text) {
              const safeUrl = sanitizeUrl(sub.FirstURL);
              if (safeUrl) results.push({ url: safeUrl, title: sanitizeText(sub.Text.split(' - ')[0] || sub.Text, 100), description: extractSnippet(sub.Text, 180), domain: new URL(safeUrl).hostname, source: 'duckduckgo-related', sourceWeight: INTERNET_SEARCH_CONFIG.SOURCE_WEIGHTS['duckduckgo-related'] * 0.7 });
            }
          }
        }
      }
    }
  } catch (e) {
    console.error('[Search] DDG API:', e.message);
  }
  return results;
}

// --- 2a. Yandex Search API v2 (официальный API Яндекс — полная библиотека результатов) ---
async function fetchYandexV2(body, apiKey) {
  const url = new URL(INTERNET_SEARCH_CONFIG.YANDEX_SEARCH_API_URL);
  const reqOpts = {
    hostname: url.hostname,
    path: url.pathname,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + apiKey,
      'User-Agent': 'MIXBot/1.2 (+https://mix-browser.local/bot)',
    },
    timeout: INTERNET_SEARCH_CONFIG.TIMEOUT_MS,
  };
  return new Promise((resolve, reject) => {
    const req = https.request(reqOpts, (r) => {
      if (r.statusCode !== 200) {
        reject(new Error('HTTP ' + r.statusCode));
        return;
      }
      let data = '';
      r.setEncoding('utf8');
      r.on('data', (c) => (data += c));
      r.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.end(body);
  });
}

// Стрип простых HTML-тегов (яндекс v2 возвращает заголовки с тегами)
function stripHtmlTags(html) {
  if (!html) return '';
  let text = String(html).replace(/<[^>]+>/g, ' ');
  text = text
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
  return text.replace(/\s+/g, ' ').trim();
}

// Пагинирует Yandex Search API v2 — забираем полную библиотеку результатов
async function searchYandexAPI(query) {
  const results = [];
  if (!isSourceHealthy('yandex-api')) return results;
  const apiKey = INTERNET_SEARCH_CONFIG.YANDEX_SEARCH_API_KEY;
  if (!apiKey || apiKey.length < 5) return results;

  const pageSize = INTERNET_SEARCH_CONFIG.YANDEX_API_PAGE_SIZE || 40;
  const maxPages = Math.min(INTERNET_SEARCH_CONFIG.YANDEX_API_MAX_PAGES || 10, 10);
  const seen = new Set();

  for (let pageIndex = 0; pageIndex < maxPages; pageIndex++) {
    let pageItems = 0;
    try {
      const body = JSON.stringify({
        query,
        region_id: 213, // Россия (RU)
        page_index: pageIndex,
        page_size: pageSize,
      });
      const data = await fetchYandexV2(body, apiKey);
      if (!data || typeof data !== 'object') break;

      // Совместимость с разными форматами ответов Yandex
      const items = Array.isArray(data.items)
        ? data.items
        : Array.isArray(data.response?.docs) ? data.response.docs
        : Array.isArray(data.response?.organic) ? data.response.organic
        : [];

      for (const item of items) {
        const url = sanitizeUrl(item.url || item.link);
        if (!url || seen.has(url)) continue;
        seen.add(url);
        const title = stripHtmlTags(item.title || item.snippet?.title || item.snippet?.html || '');
        if (!title) continue;
        const description = stripHtmlTags(item.snippet?.html || item.snippet?.description || item.description || '');
        results.push({
          url,
          title: sanitizeText(title),
          description: sanitizeText(description, 300),
          domain: new URL(url).hostname,
          source: 'yandex-api',
          sourceWeight: INTERNET_SEARCH_CONFIG.SOURCE_WEIGHTS['yandex-api'] || 3.0,
        });
        pageItems++;
      }

      // Если вернулось меньше страницы — конец библиотеки
      if (pageItems < pageSize) break;
    } catch (e) {
      console.error('[Search] Yandex API v2 error:', e.message);
      break;
    }
  }

  if (results.length > 0) reportSourceSuccess('yandex-api');
  return results;
}

// --- 2b. Yandex Search HTML (fallback) ---
async function searchYandexHTML(query) {
  const results = [];
  if (!isSourceHealthy('yandex')) return results;
  try {
    const url = `https://yandex.com/search/?text=${encodeURIComponent(query)}&lr=213`;
    const res = await secureRequest(url, { source: 'yandex' });
    const html = res.body;
    const linkRegex = /<a[^>]*class="[^"]*organic__url[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
    const textRegex = /<div[^>]*class="[^"]*organic__text[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;
    const links = []; let match;
    while ((match = linkRegex.exec(html)) !== null) links.push({ url: match[1], title: match[2] });
    const texts = [];
    while ((match = textRegex.exec(html)) !== null) texts.push(match[1]);
    for (let i = 0; i < Math.min(links.length, 8); i++) {
      const link = links[i];
      let realUrl = link.url;
      try {
        const u = new URL(realUrl, 'https://yandex.com');
        const urlParam = u.searchParams.get('url') || u.searchParams.get('target');
        if (urlParam) realUrl = decodeURIComponent(urlParam);
      } catch {}
      const safeUrl = sanitizeUrl(realUrl);
      if (!safeUrl) continue;
      const title = sanitizeText(link.title.replace(/<[^>]*>/g, ''));
      const description = extractSnippet(texts[i] || '', 180);
      if (title.length < 3) continue;
      results.push({ url: safeUrl, title, description: description || title, domain: new URL(safeUrl).hostname, source: 'yandex', sourceWeight: INTERNET_SEARCH_CONFIG.SOURCE_WEIGHTS['yandex'] });
    }
  } catch (e) {
    if (!e.message.includes('302')) console.error('[Search] Yandex:', e.message);
  }
  return results;
}

// --- 2. Wikipedia API (RU + EN) ---
async function searchWikipedia(query, lang = 'ru') {
  const results = [];
  const sourceName = lang === 'ru' ? 'wikipedia-ru' : 'wikipedia-en';
  if (!isSourceHealthy(sourceName)) return results;
  try {
    const apiUrl = lang === 'ru' ? INTERNET_SEARCH_CONFIG.WIKIPEDIA_API_RU : INTERNET_SEARCH_CONFIG.WIKIPEDIA_API_EN;
    const url = `${apiUrl}?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=5&origin=*`;
    const res = await secureRequest(url, { source: sourceName, skipTiming: true });
    const data = JSON.parse(res.body);
    if (data.query && data.query.search && Array.isArray(data.query.search)) {
      for (const item of data.query.search) {
        const safeUrl = sanitizeUrl(`https://${lang}.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`);
        if (safeUrl) {
          results.push({ url: safeUrl, title: sanitizeText(item.title), description: extractSnippet(item.snippet, 180), domain: `${lang}.wikipedia.org`, source: 'wikipedia', sourceWeight: INTERNET_SEARCH_CONFIG.SOURCE_WEIGHTS['wikipedia'] });
        }
      }
    }
  } catch (e) {
    if (!e.message.includes('429')) console.error(`[Search] Wikipedia ${lang}:`, e.message);
  }
  return results;
}

// --- 3. Brave Search HTML ---
async function searchBrave(query) {
  const results = [];
  if (!isSourceHealthy('brave')) return results;
  try {
    const url = `https://search.brave.com/search?q=${encodeURIComponent(query)}&source=web`;
    const res = await secureRequest(url, { source: 'brave' });
    const html = res.body;
    const snippetRegex = /<a[^>]*class="[^"]*result-header[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
    const descRegex = /<p[^>]*class="[^"]*snippet-description[^"]*"[^>]*>([\s\S]*?)<\/p>/gi;
    const links = []; let match;
    while ((match = snippetRegex.exec(html)) !== null) links.push({ url: match[1], title: match[2] });
    const descs = [];
    while ((match = descRegex.exec(html)) !== null) descs.push(match[1]);
    for (let i = 0; i < Math.min(links.length, 8); i++) {
      const link = links[i];
      let realUrl = link.url;
      try {
        const u = new URL(realUrl, 'https://search.brave.com');
        const urlParam = u.searchParams.get('url') || u.searchParams.get('u');
        if (urlParam) realUrl = decodeURIComponent(urlParam);
      } catch {}
      const safeUrl = sanitizeUrl(realUrl);
      if (!safeUrl) continue;
      const title = sanitizeText(link.title.replace(/<[^>]*>/g, ''));
      const description = extractSnippet(descs[i] || '', 180);
      if (title.length < 3) continue;
      results.push({ url: safeUrl, title, description: description || title, domain: new URL(safeUrl).hostname, source: 'brave', sourceWeight: INTERNET_SEARCH_CONFIG.SOURCE_WEIGHTS['brave'] });
    }
  } catch (e) {
    if (!e.message.includes('429')) console.error('[Search] Brave:', e.message);
  }
  return results;
}

// --- 4. Yandex Search HTML ---
async function searchYandex(query) {
  const results = [];
  if (!isSourceHealthy('yandex')) return results;
  try {
    const url = `https://yandex.com/search/?text=${encodeURIComponent(query)}&lr=213`;
    const res = await secureRequest(url, { source: 'yandex' });
    const html = res.body;
    const linkRegex = /<a[^>]*class="[^"]*organic__url[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
    const textRegex = /<div[^>]*class="[^"]*organic__text[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;
    const links = []; let match;
    while ((match = linkRegex.exec(html)) !== null) links.push({ url: match[1], title: match[2] });
    const texts = [];
    while ((match = textRegex.exec(html)) !== null) texts.push(match[1]);
    for (let i = 0; i < Math.min(links.length, 8); i++) {
      const link = links[i];
      let realUrl = link.url;
      try {
        const u = new URL(realUrl, 'https://yandex.com');
        const urlParam = u.searchParams.get('url') || u.searchParams.get('target');
        if (urlParam) realUrl = decodeURIComponent(urlParam);
      } catch {}
      const safeUrl = sanitizeUrl(realUrl);
      if (!safeUrl) continue;
      const title = sanitizeText(link.title.replace(/<[^>]*>/g, ''));
      const description = extractSnippet(texts[i] || '', 180);
      if (title.length < 3) continue;
      results.push({ url: safeUrl, title, description: description || title, domain: new URL(safeUrl).hostname, source: 'yandex', sourceWeight: INTERNET_SEARCH_CONFIG.SOURCE_WEIGHTS['yandex'] });
    }
  } catch (e) {
    if (!e.message.includes('302')) console.error('[Search] Yandex:', e.message);
  }
  return results;
}

// --- 5. Google Search (скрейпинг) ---
async function searchGoogle(query) {
  const results = [];
  if (!isSourceHealthy('google')) return results;
  try {
    const url = `https://www.google.com/search?q=${encodeURIComponent(query)}&hl=ru`;
    const res = await secureRequest(url, { source: 'google', retries: 1 });
    const html = res.body;
    // Google результаты имеют очень сложную структуру, извлекаем базово
    const linkRegex = /<a[^>]*href="\/url\?q=([^&]+)&[^"]*"[^>]*class="[^"]*title-link[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;
    const descRegex = /<span[^>]*class="[^"]*aCOpRe[^"]*"[^>]*>([\s\S]*?)<\/span>/gi;
    const links = []; let match;
    while ((match = linkRegex.exec(html)) !== null) {
      const safeUrl = sanitizeUrl(decodeURIComponent(match[1]));
      if (safeUrl) links.push({ url: safeUrl, title: match[2] });
    }
    const descs = [];
    while ((match = descRegex.exec(html)) !== null) descs.push(match[1]);
    for (let i = 0; i < Math.min(links.length, 8); i++) {
      const safeUrl = links[i].url;
      const title = sanitizeText(links[i].title.replace(/<[^>]*>/g, ''));
      const description = extractSnippet(descs[i] || '', 180);
      if (title.length < 3) continue;
      results.push({ url: safeUrl, title, description: description || title, domain: new URL(safeUrl).hostname, source: 'google', sourceWeight: INTERNET_SEARCH_CONFIG.SOURCE_WEIGHTS['google'] });
    }
  } catch (e) {
    if (!e.message.includes('403') && !e.message.includes('429')) console.error('[Search] Google:', e.message);
  }
  return results;
}

// --- 5b. Bing Search (скрейпинг) ---
// Bing прячет ссылки в редирект /ck/a?...&u=a1<base64url>.
function unwrapBingUrl(raw) {
  try {
    // В HTML ссылки приходят с &amp; — иначе параметр u не находится.
    const cleaned = String(raw || '').replace(/&amp;/g, '&');
    const u = new URL(cleaned, 'https://www.bing.com');
    if (/(^|\.)bing\.com$/i.test(u.hostname) && u.pathname.startsWith('/ck/a')) {
      const b64 = u.searchParams.get('u');
      if (b64 && b64.startsWith('a1')) {
        const s = b64.slice(2).replace(/-/g, '+').replace(/_/g, '/');
        const decoded = Buffer.from(s + '='.repeat((4 - (s.length % 4)) % 4), 'base64').toString('utf8');
        if (/^https?:\/\//i.test(decoded)) return decoded;
      }
    }
    return raw;
  } catch { return raw; }
}

async function searchBing(query) {
  const results = [];
  if (!isSourceHealthy('bing')) return results;
  try {
    const url = `https://www.bing.com/search?q=${encodeURIComponent(query)}&setlang=ru`;
    const res = await secureRequest(url, { source: 'bing' });
    const html = res.body;
    const blockRegex = /<li[^>]*class="[^"]*b_algo[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
    let block; let count = 0;
    while ((block = blockRegex.exec(html)) !== null && count < 8) {
      const chunk = block[1];
      const link = chunk.match(/<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
      if (!link) continue;
      const safeUrl = sanitizeUrl(unwrapBingUrl(link[1]));
      if (!safeUrl) continue;
      const title = sanitizeText(link[2].replace(/<[^>]*>/g, ''));
      if (title.length < 3) continue;
      const descMatch = chunk.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
      const description = extractSnippet(descMatch ? descMatch[1] : '', 180);
      results.push({ url: safeUrl, title, description: description || title, domain: new URL(safeUrl).hostname, source: 'bing', sourceWeight: INTERNET_SEARCH_CONFIG.SOURCE_WEIGHTS['bing'] });
      count++;
    }
  } catch (e) {
    if (!e.message.includes('429')) console.error('[Search] Bing:', e.message);
  }
  return results;
}

// --- 6. Seznam Search (скрейпинг) ---
async function searchSeznam(query) {
  const results = [];
  if (!isSourceHealthy('seznam')) return results;
  try {
    const url = `https://search.seznam.cz/search?q=${encodeURIComponent(query)}`;
    const res = await secureRequest(url, { source: 'seznam' });
    const html = res.body;
    // Seznam имеет специфическую структуру
    const linkRegex = /<a[^>]*class="[^"]*link-title[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
    const links = []; let match;
    while ((match = linkRegex.exec(html)) !== null) links.push({ url: match[1], title: match[2] });
    for (const link of links.slice(0, 8)) {
      const safeUrl = sanitizeUrl(new URL(link.url, 'https://search.seznam.cz').href);
      if (!safeUrl) continue;
      const title = sanitizeText(link.title.replace(/<[^>]*>/g, ''));
      if (title.length < 3) continue;
      results.push({ url: safeUrl, title, description: '', domain: new URL(safeUrl).hostname, source: 'seznam', sourceWeight: INTERNET_SEARCH_CONFIG.SOURCE_WEIGHTS['seznam'] });
    }
  } catch (e) {
    console.error('[Search] Seznam:', e.message);
  }
  return results;
}

// --- Умное объединение ---
function mergeAndRankResults(results, parsedQuery) {
  const seen = new Set();
  const unique = results.filter(r => {
    const key = r.url;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const ranked = unique.map(r => ({
    ...r,
    // Дополнительный бонус если заголовок содержит запрос (точное совпадение)
    queryBonus: parsedQuery.terms.some(t => (r.title.toLowerCase() + r.description.toLowerCase()).includes(t.toLowerCase())) ? 0.5 : 0,
    rankScore: (r.sourceWeight || 1) * 1.5 + (r.score || 0),
  }));

  // Применяем query bonus для точных совпадений
  ranked.forEach(r => { r.rankScore += r.queryBonus; });

  ranked.sort((a, b) => b.rankScore - a.rankScore);
  return ranked.map((r, i) => ({ ...r, position: i + 1 }));
}

// --- Основная функция поиска ---
async function searchInternet(query, options = {}) {
  const rawQuery = query;
  const parsed = parseQuery(rawQuery);
  const cleanQuery = sanitizeInput(parsed.raw);
  if (!cleanQuery || cleanQuery.length < 2) return [];

  if (!checkRateLimit()) {
    console.warn('[Search] Rate limit exceeded');
    return [];
  }

  await waitForDelay();
  const safeLevel = options.safeSearch || 'moderate';
  const lang = detectLanguage(cleanQuery);

  // Формируем запрос для внешних источников (с фразами и минусами)
  const externalQuery = parsed.phrases.length > 0
    ? parsed.phrases.slice(0, 3).join(' ') + ' ' + parsed.terms.slice(0, 5).join(' ')
    : parsed.terms.slice(0, 8).join(' ');

  if (!externalQuery) return [];

  // Параллельный поиск по всем источникам
  const promises = [
    searchDuckDuckGoAPI(externalQuery),
    searchWikipedia(externalQuery, 'ru'),
    searchBrave(externalQuery),
    searchYandexAPI(externalQuery),
    searchYandex(externalQuery),
    searchGoogle(externalQuery),
    searchBing(externalQuery),
  ];
  // Wikipedia EN для английских и смешанных запросов
  if (lang !== 'ru' || (/[a-z]/.test(cleanQuery))) {
    promises.push(searchWikipedia(externalQuery, 'en'));
  }
  // Seznam для русского языка
  if (lang === 'ru') {
    promises.push(searchSeznam(externalQuery));
  }

  const settled = await Promise.allSettled(promises);
  const allResults = [];
  for (const result of settled) {
    if (result.status === 'fulfilled' && Array.isArray(result.value)) {
      allResults.push(...result.value);
    }
  }

  // Умное объединение
  const merged = mergeAndRankResults(allResults, parsed);

  // Фильтр по минусам и безопасный поиск
  const filtered = merged
    .filter(r => !parsed.minus.some(m => r.url.includes(m) || r.title.includes(m)))
    .filter(r => safeSearch.isSafe(r, safeLevel));

  // Кэшируем локально
  for (const r of filtered.slice(0, INTERNET_SEARCH_CONFIG.MAX_RESULTS)) {
    try {
      upsertPage({
        url: r.url,
        title: r.title,
        description: r.description || '',
        content: r.description || '',
        domain: r.domain,
        language: 'ru',
        region: 'world',
        status_code: 200,
        content_type: 'text/html',
        crawled_at: Date.now(),
        rank_score: r.rankScore || 1,
        word_count: (r.description || '').split(/\s+/).length,
        outbound_links: '[]',
      });
      indexPage({ url: r.url, title: r.title, description: r.description || '', content: r.description || '', domain: r.domain, word_count: (r.description || '').split(/\s+/).length });
    } catch {}
  }

  // Добавляем локальные изображения если есть результаты
  if (options.includeImages && filtered.length === 0) {
    const images = searchImages(cleanQuery, { limit: 5 });
    if (images.results && images.results.length > 0) {
      return filtered.slice(0, INTERNET_SEARCH_CONFIG.MAX_RESULTS).concat(images.results.slice(0, 5));
    }
  }

  return filtered.slice(0, INTERNET_SEARCH_CONFIG.MAX_RESULTS);
}

// --- Поиск по изображениям с приоритетом локальной базы ---
function searchImagesFromLocal(query) {
  return searchImages(query, { limit: 10 });
}

module.exports = {
  searchInternet,
  searchImagesFromLocal,
  getSearchHealth,
  getSourceHealth,
  INTERNET_SEARCH_CONFIG,
  unwrapBingUrl,
  extractSnippet,
  parseQuery,
  detectLanguage,
  stripHtmlTags,
};
