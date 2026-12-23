const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const config = require('./config');
const { load, save } = require('./database');
const { search, getStats } = require('./indexer');
const { startCrawl, stopCrawl, getCrawlStats } = require('./crawler');
const { searchImages, getImageFormats } = require('./image-search');
const { searchCache } = require('./cache');
const { diskCache } = require('./disk-cache');
const { rateLimiter, rateLimitMiddleware } = require('./rate-limit');
const { generateSelfSignedCert, loadCert } = require('./https-cert');
const { searchImagesFromLocal } = require('./internet-search');
const securityV3 = require('./security-enhanced');
const rateLimiterV2 = new securityV3.RateLimiterV2();
const csrfProtector = securityV3.csrfProtector;
const { getClientIp } = securityV3;
const { kg } = require('./knowledge-graph');
const { analytics, ipAnonymizer } = require('./indexer');
const { searchVideos, getVideoSources } = require('./video-search');
const { searchNews, getNewsCategories } = require('./news-search');
const { getRelatedSearches, getTrendingQueries, recordQuery } = require('./related-search');
const { searchAnalytics, analyticsMiddleware } = require('./search-analytics');
const { qExternal, norm } = require('./external-apis');
const mediaExternal = require('./media-external');
const { getInstantAnswer } = require('./instant-answers');
const { extractOperators, normalizeFilters, filterKey } = require('./search-filters');

const externalMediaEnabled = () => process.env.MIX_DISABLE_EXTERNAL_MEDIA !== '1';
function mergeVertical(local, external, limit) {
  const seen = new Set((local.results || []).map((r) => r.url));
  const extra = (external || []).filter((r) => r && r.url && !seen.has(r.url));
  local.results = (local.results || []).concat(extra).slice(0, limit);
  local.total = (local.total || 0) + extra.length;
  local.external = extra.length;
  return local;
}

// Исходящие запросы через Tor-прокси браузера, если он включён.
if (process.env.MIX_TOR_PROXY) {
  try {
    const p = require('./socks-agent').installSocksProxy(process.env.MIX_TOR_PROXY);
    console.log(`[MIX Search] Исходящие запросы через Tor: ${p.host}:${p.port}`);
  } catch (e) {
    console.error('[MIX Search] Ошибка Tor-прокси:', e.message);
  }
}

const POPULAR_QUERIES = [
  'наука и космос', 'технологии', 'музыка', 'путешествия', 'спорт', 'криптовалюта', 'новости',
  'архитектура', 'фотография', 'психология', 'еда', 'кино', 'природа', 'горы и север', 'литература',
  'искусство', 'история', 'игры', 'здоровье', 'экономика'
];

const app = express();
app.set('trust proxy', true); // Доверяем X-Forwarded-For от nginx (анонимизация клиентов)
app.use(helmet({
  crossOriginResourcePolicy: false,
  contentSecurityPolicy: false,
  hsts: config.ENABLE_HTTPS ? { maxAge: 31536000, includeSubDomains: true } : false,
  // Заголовки, которые переопределяются максимальными значениями в собственном middleware
  frameguard: false,
  xssFilter: false,
}));
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-Requested-With'],
  credentials: false,
}));
app.use((req, res, next) => {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.sendStatus(204);
  }
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Credentials', 'false');
  // --- Максимальная безопасность ответов ---
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), midi=(), magnetometer=(), clipboard-read=(), clipboard-write=(), display-capture=(), screen-wake-lock=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Cache-Control', 'no-store');
  // Разрешаем все соединения + Google Fonts + inline стили для SPA
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' 'unsafe-hashes' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com https://*.yandex.ru https://search.seznam.cz https://www.google.com",
    "img-src 'self' data:",
    "object-src 'none'",
    "media-src 'none'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join('; '));
  next();
});
app.use(express.json({ limit: '1mb' }));

app.use('/api/', rateLimitMiddleware);
app.use('/api/search', analyticsMiddleware);

load();

// --- Admin-аутентификация управляющих endpoint'ов ---
// Токен: MIX_ADMIN_TOKEN или data/.admin-token (создаётся автоматически, 0600).
const crypto = require('node:crypto');
function loadAdminToken() {
  const fromEnv = String(process.env.MIX_ADMIN_TOKEN || '').trim();
  if (fromEnv) return fromEnv;
  const dir = process.env.MIX_DATA_DIR || path.join(__dirname, 'data');
  const file = path.join(dir, '.admin-token');
  try {
    if (fs.existsSync(file)) {
      const saved = fs.readFileSync(file, 'utf8').trim();
      if (saved) return saved;
    }
    fs.mkdirSync(dir, { recursive: true });
    const token = crypto.randomBytes(24).toString('hex');
    fs.writeFileSync(file, token, { mode: 0o600 });
    try { fs.chmodSync(file, 0o600); } catch { /* windows */ }
    console.log('[MIX Search] Admin token: ' + file);
    return token;
  } catch (e) {
    console.error('[MIX Search] Не удалось создать admin-токен:', e.message);
    return '';
  }
}
const ADMIN_TOKEN = loadAdminToken();
function requireAdmin(req, res, next) {
  if (!ADMIN_TOKEN) return res.status(503).json({ error: 'admin token is not configured' });
  const header = String(req.get('x-admin-token') || '');
  const auth = String(req.get('authorization') || '');
  const bearer = /^Bearer\s+/i.test(auth) ? auth.replace(/^Bearer\s+/i, '').trim() : '';
  const supplied = header || bearer;
  const a = Buffer.from(ADMIN_TOKEN);
  const b = Buffer.from(supplied || '');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: 'admin token required' });
  }
  next();
}

// Статические файлы интерфейса поиска
app.use(express.static(path.join(__dirname, 'public')));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

// --- Privacy: анонимность ---

// Анонимизация IP для клиента
app.get('/api/privacy/anonymize-ip', (req, res) => {
  const anonymized = ipAnonymizer.anonymizeIP(getClientIp(req));
  res.json({ ip: anonymized || 'anonymous', isAnonymous: !anonymized || anonymized === 'anonymous' });
});

// Privacy stats (differentially private)
app.get('/api/privacy/stats', (req, res) => {
  res.json(analytics.getPrivacyReport());
});

// PrivacyCohorts - локальные интересы
app.get('/api/privacy/cohort', (req, res) => {
  res.json(analytics.cohorts.getCohort());
});

// Clear privacy data
app.post('/api/privacy/clear', requireAdmin, (req, res) => {
  analytics.clear();
  ipAnonymizer.cache.clear();
  res.json({ ok: true });
});

// --- Knowledge Graph ---

// KG: поиск сущностей
app.get('/api/kg/search', (req, res) => {
  try {
    const { q, type } = req.query;
    if (!q || q.trim().length < 2) return res.json([]);
    let entities = kg.findEntities(q.trim());
    if (type) entities = entities.filter(e => e.type === type);
    res.json(entities.map(e => ({
      name: e.name,
      type: e.type,
      description: (e.description || '').substring(0, 200),
      authority: kg.computeEntityAuthority(e),
      urls: Array.from(e.urls).slice(0, 5),
    })));
  } catch (e) {
    res.json([]);
  }
});

// KG: local info для сущности
app.get('/api/kg/local-info', (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) return res.json(null);
    const info = kg.getLocalInfo(q.trim());
    res.json(info);
  } catch (e) {
    res.json(null);
  }
});

// KG: перестроение Knowledge Graph
app.post('/api/kg/rebuild', requireAdmin, (req, res) => {
  try {
    // Принудительное перестроение
    const { kg } = require('./knowledge-graph');
    // Удаляем кэш
    kg._built = false;
    kg._buildGraph();
    res.json({ ok: true, entities: kg.findEntities('MIX').length });
  } catch (e) {
    res.json({ ok: false, error: e.message });
  }
});

// KG: disambiguation
app.get('/api/kg/disambiguate', (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) return res.json([]);
    res.json(kg.disambiguate(q.trim()));
  } catch (e) {
    res.json([]);
  }
});

// KG: related entities
app.get('/api/kg/related', (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) return res.json([]);
    res.json(kg.getRelatedEntities(q.trim(), 10));
  } catch (e) {
    res.json([]);
  }
});

// Главная страница — поисковик
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'search.html'));
});

// Синоним роута /search (для совместимости)
app.get('/search', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'search.html'));
});

// Catch-all для отсутствующих роутов на главной странице
// (Moved to end — catch-all must be after all specific routes in Express 4)

// API: поиск (с кэшированием)
app.get('/api/search', async (req, res) => {
  try {
    const t0 = Date.now();
    const { q, region, limit, offset, safe, period, site, filetype, dateFrom, dateTo } = req.query;
    if (!q || q.trim().length === 0) {
      return res.json({
        query: '',
        results: [],
        total: 0,
        region: region || config.DEFAULT_REGION,
        words: [],
        instantAnswer: null,
        safe: safe || config.SAFE_SEARCH_DEFAULT,
        spellCheck: null,
        searchTimeMs: Date.now() - t0,
      });
    }

    // DOS Protection: complexity check
    const complexity = securityV3.computeQueryComplexity(q.trim());
    if (complexity > securityV3.SECURITY_CONFIG.DOS.MAX_COMPLEXITY) {
      return res.status(400).json({ error: 'Query too complex', complexity });
    }

    // Rate limiting v2 (per IP + per query)
    const rateCheck = rateLimiterV2.check(req);
    if (!rateCheck.allowed) {
      res.setHeader('X-Rate-Limit-Reset', rateCheck.resetAt);
      res.setHeader('Retry-After', Math.max(0, rateCheck.resetAt - Date.now()) / 1000);
      return res.status(429).json({ error: 'Rate limited', reason: rateCheck.reason });
    }

    // Malware domain check
    if (securityV3.isMalwareDomain(new URL(q.trim(), 'http://localhost').hostname)) {
      return res.status(403).json({ error: 'Blocked malware domain' });
    }

    if (q.trim().length > config.MAX_QUERY_LENGTH) {
      return res.status(400).json({ error: 'Query too long' });
    }

    const safeMode = safe || config.SAFE_SEARCH_DEFAULT;
    const lim = parseInt(limit) || config.DEFAULT_LIMIT;
    const off = parseInt(offset) || 0;

    // Операторы site:/filetype: в запросе; явные параметры API имеют приоритет.
    const ops = extractOperators(q.trim());
    const cleanQuery = ops.query || q.trim();
    const filters = normalizeFilters({
      site: site || ops.site,
      filetype: filetype || ops.filetype,
      period, dateFrom, dateTo,
    });
    const fkey = filterKey(filters);

    const cached = searchCache.get(cleanQuery, region, lim, off, safeMode, fkey);
    if (cached) {
      res.set('X-Cache', 'HIT');
      return res.json(cached);
    }

    const diskCached = diskCache.get(cleanQuery, region, lim, off, safeMode, fkey);
    if (diskCached) {
      res.set('X-Cache', 'DISK-HIT');
      return res.json(diskCached);
    }

    const results = await search(cleanQuery, {
      region: region || config.DEFAULT_REGION,
      limit: lim,
      offset: off,
      safe: safeMode,
      site: filters.site,
      filetype: filters.filetype,
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
      // Поведенческий сигнал: сглаженный CTR по записанным кликам.
      userCtr: (() => { try { return searchAnalytics.getCtr(); } catch { return {}; } })(),
    });
    results.filters = filters;

    // Детерминированные zero-click ответы (калькулятор, конвертация единиц).
    try {
      const direct = getInstantAnswer(cleanQuery);
      if (direct) results.instantAnswer = direct;
    } catch { /* ignore */ }

    // Нейросетевой AI-ответ (если настроен OpenAI-совместимый endpoint).
    try {
      const { neuralAnswer } = require('./ai-provider');
      const neural = await neuralAnswer(cleanQuery, results.results);
      if (neural) results.aiAnswer = neural;
    } catch (e2) { /* локальный экстрактивный ответ уже сгенерирован при поиске */ }

    // Связанные запросы
    let related = [];
    try {
      related = getRelatedSearches(cleanQuery, 8);
    } catch {}
    results.related = related;

    res.set('X-Cache', 'MISS');
    results.searchTimeMs = Date.now() - t0;
    searchCache.set(results.query, results.region, lim, off, results.safe, results, fkey);
    diskCache.set(results.query, results.region, lim, off, results.safe, results, fkey);

    res.json(results);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'search failed' });
  }
});

// API: поиск через внешние поисковые системы (Brave, DuckDuckGo, Яндекс)
app.get('/api/search/external', async (req, res) => {
  try {
    const { q, api, region, safeMode } = req.query;
    if (!q || q.trim().length === 0) return res.json({ query: '', results: [], total: 0, external: false });
    const externalApis = require('./external-apis');
    const EXTERNAL = externalApis.EXTERNAL || {};
    if (!api || !EXTERNAL[api]) return res.status(400).json({ error: 'Invalid API specified' });

    const raw = await qExternal(api, q.trim());
    const normalized = norm(raw, api);
    const results = Array.isArray(normalized) ? normalized : (normalized ? [normalized] : []);
    res.json({ query: q.trim(), results, total: results.length, external: true, region: region || config.DEFAULT_REGION, safeMode: safeMode || 'moderate', api });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'external search failed' });
  }
});

// API: !bang команды
app.get('/api/bangs', (req, res) => {
  try {
    const { getBangs } = require('./database');
    res.json(getBangs());
  } catch (e) {
    res.json([]);
  }
});

// API: автодополнение
app.get('/api/suggest', (req, res) => {
  try {
    const { q, region } = req.query;
    if (!q || q.trim().length < 2) return res.json([]);
    const last = q.trim().toLowerCase().split(/\s+/).pop();
    if (last.length < 2) return res.json([]);

    const { getTermIndex, getAllPages } = require('./database');
    const like = last;
    const termIndex = getTermIndex();
    const suggestions = new Set();

    for (const term in termIndex) {
      if (term.includes(like)) suggestions.add(term);
      if (suggestions.size >= 8) break;
    }

    const pages = getAllPages();
    for (const p of pages) {
      if (p.title && p.title.toLowerCase().includes(like)) {
        suggestions.add(p.title.toLowerCase());
      }
      if (suggestions.size >= 12) break;
    }

    if (suggestions.size === 0) {
      const q = String(q || '').trim().toLowerCase();
      for (const pq of POPULAR_QUERIES) {
        if (pq.includes(q)) suggestions.add(pq);
        if (suggestions.size >= 6) break;
      }
    }

    res.json(Array.from(suggestions).slice(0, 8));
  } catch (e) {
    console.error(e);
    res.json([]);
  }
});

// API: проверка орфографии
app.get('/api/spell-check', (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 3) return res.json({ corrected: null, suggestions: [] });
    const { checkQuery } = require('./spell-check');
    res.json(checkQuery(q.trim()));
  } catch (e) {
    res.json({ corrected: null, suggestions: [] });
  }
});

// API: безопасный поиск (чтение настройки)
app.get('/api/safe-search', (req, res) => {
  res.json({ safe: config.SAFE_SEARCH_DEFAULT || 'moderate' });
});

// API: поиск по изображениям
app.get('/api/search/images', async (req, res) => {
  try {
    const { q, region, limit, offset, safe, format } = req.query;
    const query = String(q || '').trim();
    if (!query) return res.json({ query: '', results: [], total: 0, region: region || config.DEFAULT_REGION });
    const lim = Math.min(Math.max(parseInt(limit) || 20, 1), 50);
    const off = Math.max(parseInt(offset) || 0, 0);
    const results = searchImages(query, {
      region: region || config.DEFAULT_REGION,
      limit: lim,
      offset: off,
      safe: safe || config.SAFE_SEARCH_DEFAULT,
      format: format || null,
    });
    if (off === 0 && externalMediaEnabled()) {
      try { mergeVertical(results, await mediaExternal.externalImages(query, lim, safe || config.SAFE_SEARCH_DEFAULT), lim); } catch (e2) { /* best effort */ }
    }
    res.json(results);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'image search failed' });
  }
});

// API: поиск по видео
app.get('/api/search/videos', async (req, res) => {
  try {
    const { q, region, limit, offset, safe, source } = req.query;
    const query = String(q || '').trim();
    if (!query) return res.json({ query: '', results: [], total: 0, region: region || config.DEFAULT_REGION });
    const lim = Math.min(Math.max(parseInt(limit) || 20, 1), 50);
    const off = Math.max(parseInt(offset) || 0, 0);
    const results = searchVideos(query, {
      region: region || config.DEFAULT_REGION,
      limit: lim,
      offset: off,
      safe: safe || config.SAFE_SEARCH_DEFAULT,
      source: source || null,
    });
    if (off === 0 && externalMediaEnabled()) {
      try { mergeVertical(results, await mediaExternal.externalVideos(query, lim), lim); } catch (e2) { /* best effort */ }
    }
    res.json(results);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'video search failed' });
  }
});

// API: поиск по новостям
app.get('/api/search/news', async (req, res) => {
  try {
    const { q, region, limit, offset, safe, dateFrom, dateTo, category } = req.query;
    const query = String(q || '').trim();
    const lim = Math.min(Math.max(parseInt(limit) || 20, 1), 50);
    const off = Math.max(parseInt(offset) || 0, 0);
    const results = searchNews(query, {
      region: region || config.DEFAULT_REGION,
      limit: lim,
      offset: off,
      safe: safe || config.SAFE_SEARCH_DEFAULT,
      dateFrom: dateFrom || null,
      dateTo: dateTo || null,
      category: category || null,
    });
    if (query && off === 0 && externalMediaEnabled()) {
      try { mergeVertical(results, await mediaExternal.externalNews(query, lim, region || config.DEFAULT_REGION), lim); } catch (e2) { /* best effort */ }
    }
    res.json(results);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'news search failed' });
  }
});

// API: связанные запросы (v2 - из related.js)
app.get('/api/search/related', (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) return res.json([]);
    const { getRelatedQuestions } = require('./related');
    const related = getRelatedQuestions(q.trim(), 8);
    res.json(related);
  } catch (e) {
    res.json([]);
  }
});

// API: трендовые запросы
app.get('/api/search/trending', (req, res) => {
  try {
    const { limit } = req.query;
    const trending = getTrendingQueries(parseInt(limit) || 10);
    res.json(trending);
  } catch (e) {
    res.json([]);
  }
});

// API: форматы изображений
app.get('/api/search/image-formats', (req, res) => {
  try {
    const formats = getImageFormats();
    res.json(formats);
  } catch (e) {
    res.json([]);
  }
});

// API: источники видео
app.get('/api/search/video-sources', (req, res) => {
  try {
    const sources = getVideoSources();
    res.json(sources);
  } catch (e) {
    res.json([]);
  }
});

// API: категории новостей
app.get('/api/search/news-categories', (req, res) => {
  try {
    const categories = getNewsCategories();
    res.json(categories);
  } catch (e) {
    res.json([]);
  }
});

// API: аналитика поиска
app.get('/api/analytics/stats', (req, res) => {
  try {
    res.json(searchAnalytics.getStats());
  } catch (e) {
    res.json({ totalSearches: 0, uniqueQueries: 0, emptyResultsCount: 0, lastUpdated: 0 });
  }
});

app.get('/api/analytics/trending', (req, res) => {
  try {
    const { limit } = req.query;
    res.json(searchAnalytics.getTrending(parseInt(limit) || 10));
  } catch (e) {
    res.json([]);
  }
});

app.get('/api/analytics/empty-results', (req, res) => {
  try {
    const { limit } = req.query;
    res.json(searchAnalytics.getEmptyResults(parseInt(limit) || 20));
  } catch (e) {
    res.json([]);
  }
});

// Клик по результату: неявная обратная связь (без IP/идентификаторов) для обучения ранжированию.
app.post('/api/search/click', (req, res) => {
  try {
    const { query, url, position, results } = req.body || {};
    res.json({ ok: searchAnalytics.recordClick({ query, url, position, results }) });
  } catch (e) {
    res.status(400).json({ ok: false });
  }
});

app.get('/api/analytics/ctr', (req, res) => {
  try { res.json(searchAnalytics.getCtr()); } catch { res.json({}); }
});

// API: здоровье источников интернет-поиска
app.get('/api/search/health', (req, res) => {
  try {
    const { getSearchHealth } = require('./internet-search');
    res.json(getSearchHealth());
  } catch (e) {
    res.json({ overall: 'unknown', sources: {} });
  }
});

// API: статистика индекса (обновлённая)
app.get('/api/stats', (req, res) => {
  try {
    const stats = getStats();
    const crawlStats = getCrawlStats();
    const cacheStats = searchCache.stats();
    const diskCacheStats = diskCache.stats();
    const rateStats = rateLimiter.stats();
    const analyticsStats = searchAnalytics.getStats();
    res.json({
      ...stats,
      ...crawlStats,
      cache: cacheStats,
      diskCache: diskCacheStats,
      rateLimit: rateStats,
      analytics: analyticsStats,
      // Мониторинг: аптайм и память процесса (для дашборда/health-проверок).
      uptimeSec: Math.round(process.uptime()),
      memoryMB: Math.round(process.memoryUsage().rss / (1024 * 1024)),
    });
  } catch (e) {
    res.json({ pages: 0, terms: 0, queue: [], cache: {}, diskCache: {}, rateLimit: {}, analytics: {} });
  }
});

// API: регионы
app.get('/api/regions', (req, res) => {
  try {
    const { getRegions } = require('./database');
    res.json(getRegions());
  } catch (e) {
    res.json([]);
  }
});

// Админ-страница управления краулером (токен вводится на странице).
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// API: статистика краулинга
app.get('/api/crawl/stats', requireAdmin, (req, res) => {
  try { res.json(getCrawlStats()); } catch (e) { res.json({}); }
});

// API: запуск краулинга
app.post('/api/crawl/start', requireAdmin, (req, res) => {
  try {
    const { seeds, maxDepth } = req.body || {};
    startCrawl({ seeds, maxDepth });
    res.json({ ok: true, message: 'Crawling started' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// API: остановка краулинга
app.post('/api/crawl/stop', requireAdmin, (req, res) => {
  stopCrawl();
  res.json({ ok: true });
});

// API: очистка кэша поиска
app.post('/api/cache/clear', requireAdmin, (req, res) => {
  searchCache.clear();
  res.json({ ok: true });
});

// API: статус HTTPS-сертификатов
app.get('/api/https/cert-status', (req, res) => {
  const certExists = fs.existsSync(config.CERT_PATH) && fs.existsSync(config.KEY_PATH);
  res.json({
    httpsEnabled: config.ENABLE_HTTPS,
    httpsPort: config.HTTPS_PORT,
    certExists,
    certDir: config.CERT_DIR,
  });
});

// API: генерация самоподписанного сертификата
app.post('/api/https/generate-cert', requireAdmin, (req, res) => {
  try {
    const result = generateSelfSignedCert();
    res.json({ ok: true, cert: result.cert, key: result.key });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Catch-all для неизвестных путей — сервируем search.html (совместимость с SPA)
// Express 5: именованный wildcard /*splat (голый '*' больше не поддерживается).
app.get('/*splat', (req, res) => {
  if (req.url.startsWith('/api/')) {
    res.status(404).json({ error: 'Not found' });
  } else {
    res.sendFile(path.join(__dirname, 'public', 'search.html'));
  }
});

// Обработка ошибок
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

function start() {
  const server = app.listen(config.PORT, config.HOST, () => {
    console.log(`[MIX Search] HTTP сервер: http://${config.HOST}:${config.PORT}`);
    console.log(`[MIX Search] Интерфейс: http://${config.HOST}:${config.PORT}/`);
    console.log(`[MIX Search] Публичный доступ: ${config.HOST === '0.0.0.0' ? 'ВКЛ' : 'ВЫКЛ'}`);
    console.log(`[MIX Search] Безопасный поиск: ${config.SAFE_SEARCH_DEFAULT}`);
    console.log(`[MIX Search] Rate limiting: ${config.RATE_LIMIT_ENABLED ? 'ВКЛ' : 'ВЫКЛ'}`);
    console.log(`[MIX Search] Кэш: ${config.CACHE_ENABLED ? 'ВКЛ' : 'ВЫКЛ'}`);
  });
  return server;
}

function startHttps() {
  if (!config.ENABLE_HTTPS) return null;
  try {
    const { cert, key } = loadCert();
    const httpsServer = https.createServer({
      cert, key,
      minVersion: 'TLSv1.2',
      maxVersion: 'TLSv1.3',
    }, app).listen(config.HTTPS_PORT, config.HOST, () => {
      console.log(`[MIX Search] HTTPS сервер: https://${config.HOST}:${config.HTTPS_PORT}`);
    });
    return httpsServer;
  } catch (e) {
    console.error('[MIX Search] Ошибка запуска HTTPS:', e.message);
    return null;
  }
}

if (require.main === module) {
  start();
  startHttps();
}

module.exports = { app, start, startHttps };
