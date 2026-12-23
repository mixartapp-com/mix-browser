// Crawler: queue-driven BFS with robots.txt, depth/page limits and an SSRF guard.
const http = require('node:http');
const https = require('node:https');
const urlModule = require('node:url');
const fs = require('node:fs');
const {
  load, save,
  upsertPage, addToQueue, getCrawlQueue, setCrawlQueue, getAllPages,
} = require('./database');
const { indexPage } = require('./indexer');
const config = require('./config');

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;

const seeds = fs.existsSync(config.SEEDS_PATH)
  ? fs.readFileSync(config.SEEDS_PATH, 'utf-8').split('\n').map((s) => s.trim()).filter(Boolean)
  : [];

const visited = new Set();
const domainCount = {};
let isRunning = false;
let runPageCount = 0; // страниц обработано в ТЕКУЩЕМ запуске (лимит — на запуск)
const robotsCache = {};

function getDomain(url) {
  try { return urlModule.parse(url).hostname; } catch { return ''; }
}

// --- SSRF guard: не ходим в приватные диапазоны без явного разрешения ---
function isPrivateHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local')) return true;
  if (h === '::1' || h === '::' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const a = parseInt(m[1], 10);
  const b = parseInt(m[2], 10);
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}
function privateCrawlAllowed() {
  return process.env.MIX_ALLOW_PRIVATE_CRAWL === '1' || config.ALLOW_PRIVATE_CRAWL === true;
}

function nativeFetch(url, timeout = 15000, redirects = 0) {
  return new Promise((resolve, reject) => {
    let parsed;
    try { parsed = new URL(url); } catch { return reject(new Error('bad-url')); }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return reject(new Error('bad-protocol'));
    if (!privateCrawlAllowed() && isPrivateHost(parsed.hostname)) return reject(new Error('private-host-blocked'));

    const mod = parsed.protocol === 'https:' ? https : http;
    const req = mod.get(parsed, {
      headers: {
        'User-Agent': config.USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Encoding': 'identity',
        'Connection': 'close',
      },
      timeout,
    }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < MAX_REDIRECTS) {
        res.resume();
        return nativeFetch(new URL(res.headers.location, parsed).href, timeout, redirects + 1).then(resolve, reject);
      }
      let size = 0;
      const chunks = [];
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_RESPONSE_BYTES) { req.destroy(); reject(new Error('too-large')); return; }
        chunks.push(chunk);
      });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout')));
  });
}

// --- robots.txt: группы User-agent с Allow/Disallow/Crawl-delay ---
function parseRobots(text, uaName = 'MIXBot') {
  const groups = [];
  let cur = null;
  let collectingAgents = false;
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (key === 'user-agent') {
      if (!cur || !collectingAgents) { cur = { agents: [], rules: [], delay: 0 }; groups.push(cur); collectingAgents = true; }
      cur.agents.push(val.toLowerCase());
    } else if (key === 'allow' || key === 'disallow') {
      if (cur) { cur.rules.push({ type: key, path: val }); collectingAgents = false; }
    } else if (key === 'crawl-delay') {
      if (cur) { cur.delay = Math.max(cur.delay, parseFloat(val) || 0); collectingAgents = false; }
    }
  }
  const ua = String(uaName || '').toLowerCase();
  const applicable = groups.filter((g) => g.agents.some((a) => a === '*' || ua.includes(a) || a.includes(ua)));
  const rules = [];
  let delay = 0;
  for (const g of applicable) { rules.push(...g.rules); delay = Math.max(delay, g.delay); }
  return { rules, delay };
}

function robotsAllows(parsed, pathname) {
  const target = pathname || '/';
  let best = null;
  for (const r of (parsed && parsed.rules) || []) {
    if (!r.path || !target.startsWith(r.path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.type === 'allow')) best = r;
  }
  return !best || best.type === 'allow';
}

async function canFetch(url) {
  try {
    const parsed = new URL(url);
    const base = parsed.origin;
    if (!robotsCache[base]) {
      let pr = { rules: [], delay: 0 };
      try {
        const res = await nativeFetch(base + '/robots.txt', 5000);
        if (res.status === 200) pr = parseRobots(res.text);
      } catch { /* no robots → allow */ }
      robotsCache[base] = pr;
    }
    const pr = robotsCache[base];
    const wait = Math.min(10, pr.delay) * 1000;
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    return robotsAllows(pr, parsed.pathname + parsed.search);
  } catch {
    return true;
  }
}

function normalizeUrl(link, baseUrl) {
  try {
    const resolved = urlModule.resolve(baseUrl, link);
    const parsed = urlModule.parse(resolved);
    delete parsed.hash;
    delete parsed.search;
    return urlModule.format(parsed);
  } catch {
    return null;
  }
}

function isHttp(url) { return /^https?:\/\//i.test(url); }

async function fetchSitemap(baseUrl) {
  try {
    const parsed = urlModule.parse(baseUrl);
    const base = `${parsed.protocol}//${parsed.host}`;
    const res = await nativeFetch(`${base}/sitemap.xml`, 10000);
    if (res.status !== 200) return [];
    const urls = [];
    const matches = res.text.match(/<loc>([^<]+)<\/loc>/gi) || [];
    for (const m of matches) {
      const u = m.replace(/<\/?loc>/gi, '').trim();
      if (isHttp(u)) urls.push(u);
    }
    return urls.slice(0, 100);
  } catch {
    return [];
  }
}

async function fetchPage(url) {
  try {
    const res = await nativeFetch(url, 15000);
    if (res.status !== 200) return null;
    if (!String(res.headers['content-type'] || '').includes('text/html')) return null;
    return res.text;
  } catch {
    return null;
  }
}

function extractData(html, url) {
  const cheerio = require('cheerio');
  const $ = cheerio.load(html);
  const title = $('title').first().text().trim() || '';
  const descMeta = $('meta[name="description"]').attr('content') || '';
  const ogDesc = $('meta[property="og:description"]').attr('content') || '';
  const description = descMeta || ogDesc || '';
  $('script, style, nav, footer, header, aside, noscript').remove();
  let content = $('body').text() || $('html').text();
  content = content.replace(/\s+/g, ' ').trim();

  const links = [];
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    const abs = normalizeUrl(href, url);
    if (abs && isHttp(abs)) links.push(abs);
  });

  return { title, description, content, links };
}

// Обрабатывает одну страницу и ставит найденные ссылки в очередь с глубиной.
async function crawl(url, depth = 0, maxDepth = config.MAX_CRAWL_DEPTH) {
  if (!isRunning) return { ok: false, reason: 'stopped' };
  if (depth > maxDepth) return { ok: false, reason: 'depth' };
  if (visited.has(url)) return { ok: false, reason: 'visited' };

  const maxPages = Number(config.MAX_CRAWL_PAGES) || 500;
  if (runPageCount >= maxPages) { isRunning = false; return { ok: false, reason: 'max-pages' }; }

  const domain = getDomain(url);
  if (!domain) return { ok: false, reason: 'bad-url' };
  if ((domainCount[domain] || 0) >= (config.MAX_PAGES_PER_DOMAIN || 50)) return { ok: false, reason: 'domain-limit' };
  if (!(await canFetch(url))) return { ok: false, reason: 'robots' };

  visited.add(url);
  runPageCount++;
  domainCount[domain] = (domainCount[domain] || 0) + 1;

  const html = await fetchPage(url);
  if (!html) return { ok: false, reason: 'fetch' };

  let data;
  try {
    data = extractData(html, url);
  } catch {
    return { ok: false, reason: 'parse' };
  }

  const wordCount = (data.content.match(/\S+/g) || []).length;
  upsertPage({
    url, title: data.title, description: data.description, content: data.content,
    domain, language: 'ru', region: config.DEFAULT_REGION, status_code: 200, content_type: 'text/html',
    crawled_at: Date.now(), rank_score: 0, word_count: wordCount, outbound_links: JSON.stringify(data.links.slice(0, 50)),
  });
  try {
    indexPage({ url, title: data.title, description: data.description, content: data.content, domain, word_count: wordCount });
  } catch {
    return { ok: false, reason: 'index' };
  }

  if (depth === 0 && config.FOLLOW_SITEMAP) {
    try {
      for (const su of await fetchSitemap(url)) addToQueue(su, 1);
    } catch { /* ignore */ }
  }
  if (depth < maxDepth) {
    for (const link of data.links) addToQueue(link, depth + 1);
  }
  save();
  console.log(`[CRAWL] [${depth}] ${url} (words: ${wordCount})`);
  return { ok: true };
}

async function startCrawl(options = {}) {
  if (isRunning) {
    console.log('[CRAWL] Уже запущен');
    return;
  }
  isRunning = true;
  runPageCount = 0;
  for (const k of Object.keys(domainCount)) delete domainCount[k];
  load();
  const maxDepth = options.maxDepth !== undefined ? options.maxDepth : config.MAX_CRAWL_DEPTH;
  const seedUrls = options.seeds || seeds;

  const queue = getCrawlQueue();
  // Уже обработанные URL не перекачиваем после перезапуска.
  for (const q of queue) if (q.status === 'done') visited.add(q.url);
  for (const s of seedUrls) addToQueue(s, 0);
  setCrawlQueue(queue);
  save();

  const maxPages = Number(config.MAX_CRAWL_PAGES) || 500;
  console.log(`[CRAWL] Начало. Семена: ${seedUrls.length}, глубина: ${maxDepth}, лимит: ${maxPages}`);

  // Сохранение батчами: save() переписывает весь индекс (десятки МБ), на каждой
  // записи очереди это превращало хвост из domain-limit skip'ов в часы работы.
  let sinceSave = 0;
  while (isRunning) {
    if (runPageCount >= maxPages) break;
    const q = getCrawlQueue();
    const next = q.find((x) => x.status === 'pending');
    if (!next) break;

    next.status = 'crawling';
    next.last_attempt = Date.now();

    let result = { ok: false, reason: 'error' };
    try { result = await crawl(next.url, next.depth || 0, maxDepth); } catch { result = { ok: false, reason: 'error' }; }

    if (result.ok) next.status = 'done';
    else if (result.reason === 'fetch' || result.reason === 'error') {
      next.attempts = (next.attempts || 0) + 1;
      next.status = next.attempts < 3 ? 'pending' : 'error';
    } else next.status = 'skipped';

    if (result.ok || ++sinceSave >= 20) { save(); sinceSave = 0; }
    if (config.CRAWL_DELAY_MS) await new Promise((r) => setTimeout(r, config.CRAWL_DELAY_MS));
  }

  isRunning = false;
  save();
  console.log('[CRAWL] Завершено. Страниц: ' + visited.size);
}

function stopCrawl() {
  isRunning = false;
}

function getCrawlStats() {
  load();
  const pages = getAllPages();
  const queue = getCrawlQueue();
  const byStatus = {};
  for (const q of queue) byStatus[q.status] = (byStatus[q.status] || 0) + 1;
  return { pages: pages.length, queue: queue.length, byStatus, visited: visited.size, seeds: seeds.length };
}

module.exports = {
  startCrawl, stopCrawl, getCrawlStats, crawl,
  fetchPage, extractData, fetchSitemap,
  isPrivateHost, parseRobots, robotsAllows,
};

// CLI: node search-engine/crawler.js (env: MIX_CRAWL_MAX_PAGES, MIX_CRAWL_DEPTH, MIX_CRAWL_DELAY_MS)
if (require.main === module) {
  if (process.env.MIX_CRAWL_MAX_PAGES) config.MAX_CRAWL_PAGES = Number(process.env.MIX_CRAWL_MAX_PAGES);
  if (process.env.MIX_CRAWL_DELAY_MS) config.CRAWL_DELAY_MS = Number(process.env.MIX_CRAWL_DELAY_MS);
  const maxDepth = process.env.MIX_CRAWL_DEPTH ? Number(process.env.MIX_CRAWL_DEPTH) : undefined;
  startCrawl({ maxDepth })
    .then(() => process.exit(0))
    .catch((e) => { console.error('[CRAWL] Ошибка:', e && e.message); process.exit(1); });
}
