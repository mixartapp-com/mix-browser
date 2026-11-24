// --- Безопасность: фильтрация хостов ---
const ALLOWED_HOSTS = ['127.0.0.1', 'localhost', 'mix-browser.local'];
const BLOCKED_HOSTS = ['web.archive.org', 'archive.org', 'recon.db', 'recon-tools.org'];

function safeFetch(input) {
  try {
    const url = new URL(input, 'http://localhost');
    if (BLOCKED_HOSTS.some((h) => url.hostname === h)) {
      console.warn('[SEC] Блокировка хоста:', url.hostname);
      return null;
    }
    // Можно добавить проверку ALLOWED_HOSTS, но оставим пока открытым доступ к localhost
    return input; // возврат входного параметра как placeholder для последующего real fetch
  } catch (e) {
    console.warn('[SEC] Ошибка safeFetch:', e.message);
    return null;
  }
}
// End security module

const http = require('node:http');
const https = require('node:https');
const urlModule = require('node:url');
const fs = require('node:fs');
const {
  load, save,
  upsertPage, indexPage, addToQueue, getCrawlQueue, setCrawlQueue,
} = require('./database');
const config = require('./config');

const seeds = fs.existsSync(config.SEEDS_PATH)
  ? fs.readFileSync(config.SEEDS_PATH, 'utf-8').split('\n').map(s => s.trim()).filter(Boolean)
  : [];

const visited = new Set();
const domainCount = {};
let isRunning = false;

const robotsCache = {};

// Нативный fetch с поддержкой HTTPS
function nativeFetch(url, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const parsed = urlModule.parse(url);
    const mod = parsed.protocol === 'https:' ? https : http;
    const req = mod.get(url, {
      headers: {
        'User-Agent': config.USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml',
      },
      timeout,
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        resolve({ status: res.statusCode, headers: res.headers, text: data });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('timeout'));
    });
  });
}

async function canFetch(url) {
  try {
    const parsed = urlModule.parse(url);
    const base = `${parsed.protocol}//${parsed.host}`;
    if (robotsCache[base] !== undefined) return robotsCache[base];
    const robotsUrl = `${base}/robots.txt`;
    try {
      const res = await nativeFetch(robotsUrl, 5000);
      if (res.status === 200) {
        const text = res.text;
        const disallow = [];
        let currentAgent = '*';
        for (const line of text.split('\n')) {
          const trimmed = line.trim();
          if (trimmed.startsWith('User-agent:')) {
            currentAgent = trimmed.split(':')[1].trim();
          } else if (trimmed.startsWith('Disallow:') && (currentAgent === '*' || currentAgent === 'MIXBot')) {
            disallow.push(trimmed.split(':')[1].trim());
          }
        }
        const pathPart = parsed.pathname || '/';
        const blocked = disallow.some(d => d && pathPart.startsWith(d));
        robotsCache[base] = !blocked;
        return !blocked;
      }
    } catch {}
    robotsCache[base] = true;
    return true;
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

/**
 * Извлечение URL из sitemap.xml для быстрого засева индекса домена
 */
async function fetchSitemap(baseUrl) {
  try {
    const parsed = urlModule.parse(baseUrl);
    const base = `${parsed.protocol}//${parsed.host}`;
    const sitemapUrl = `${base}/sitemap.xml`;
    const res = await nativeFetch(sitemapUrl, 10000);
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
function getDomain(url) {
  try { return urlModule.parse(url).hostname; } catch { return ''; }
}

async function fetchPage(url) {
  try {
    const res = await nativeFetch(url, 15000);
    if (res.status !== 200) return null;
    const ct = res.headers['content-type'] || '';
    if (!ct.includes('text/html')) return null;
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

async function crawl(url, depth = 0, maxDepth = config.MAX_CRAWL_DEPTH) {
  if (isRunning === false) return;
  if (depth > maxDepth) return;
  if (visited.has(url)) return;
  const domain = getDomain(url);
  if (!domain) return;
  domainCount[domain] = (domainCount[domain] || 0) + 1;
  if (domainCount[domain] > config.MAX_PAGES_PER_DOMAIN) return;

  visited.add(url);

  const ok = await canFetch(url);
  if (!ok) return;

  let html;
  try {
    html = await fetchPage(url);
  } catch (e) {
    console.log(`[CRAWL] Ошибка ${url}: ${e.message}`);
    return;
  }
  if (!html) return;

  let data;
  try {
    data = extractData(html, url);
  } catch (e) {
    console.log(`[CRAWL] Ошибка парсинга ${url}: ${e.message}`);
    return;
  }

  const wordCount = (data.content.match(/\S+/g) || []).length;
  const now = Date.now();

  upsertPage({
    url, title: data.title, description: data.description, content: data.content,
    domain, language: 'ru', region: config.DEFAULT_REGION, status_code: 200, content_type: 'text/html',
    crawled_at: now, rank_score: 0, word_count, outbound_links: JSON.stringify(data.links.slice(0, 50)),
  });

  // Sitemap для_seed на глубине 0
  if (depth === 0 && config.FOLLOW_SITEMAP) {
    try {
      const sitemapUrls = await fetchSitemap(url);
      const queue = getCrawlQueue();
      for (const su of sitemapUrls) {
        if (!visited.has(su) && !queue.find(q => q.url === su)) {
          addToQueue(su, 1);
        }
      }
      setCrawlQueue(queue);
      save();
    } catch {}
  }

  indexPage({
    url, title: data.title, description: data.description, content: data.content,
    domain, word_count: wordCount,
  });

  console.log(`[CRAWL] [${depth}] ${url} (words: ${wordCount})`);

  if (depth < maxDepth && data.links.length > 0) {
    for (const link of data.links) {
      addToQueue(link, depth + 1);
    }
  }

  await new Promise((r) => setTimeout(r, config.CRAWL_DELAY_MS));

  if (depth < maxDepth) {
    for (const link of data.links) {
      if (visited.has(link)) continue;
      if (getDomain(link) !== domain) continue;
      await crawl(link, depth + 1, maxDepth);
    }
  }
}

async function startCrawl(options = {}) {
  if (isRunning) {
    console.log('[CRAWL] Уже запущен');
    return;
  }
  isRunning = true;
  load();
  const maxDepth = options.maxDepth !== undefined ? options.maxDepth : config.MAX_CRAWL_DEPTH;
  const seedUrls = options.seeds || seeds;

  let queue = getCrawlQueue();
  queue = [];
  for (const s of seedUrls) addToQueue(s, 0);
  setCrawlQueue(queue);
  save();

  console.log(`[CRAWL] Начало краулинга. Семена: ${seedUrls.length}, глубина: ${maxDepth}`);

  while (isRunning) {
    const queue = getCrawlQueue();
    const next = queue.find(q => q.status === 'pending');
    if (!next) break;

    next.status = 'crawling';
    next.last_attempt = Date.now();
    setCrawlQueue(getCrawlQueue());
    save();

    try {
      await crawl(next.url, 0, maxDepth);
      next.status = 'done';
      setCrawlQueue(getCrawlQueue());
      save();
    } catch (e) {
      next.attempts = (next.attempts || 0) + 1;
      if (next.attempts < 3) {
        next.status = 'pending';
      } else {
        next.status = 'error';
      }
      setCrawlQueue(getCrawlQueue());
      save();
    }
  }

  isRunning = false;
  save();
  console.log('[CRAWL] Завершено. Проиндексировано страниц: ' + visited.size);
}

function stopCrawl() {
  isRunning = false;
}

function getCrawlStats() {
  load();
  const { getAllPages } = require('./database');
  const pages = getAllPages();
  const queue = getCrawlQueue();
  return { pages: pages.length, queue, visited: visited.size };
}

module.exports = { startCrawl, stopCrawl, getCrawlStats, crawl, fetchPage: fetchPage, extractData, fetchSitemap };
