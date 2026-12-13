const fs = require('node:fs');
const path = require('node:path');
const config = require('./config');

const DATA_DIR = config.DATA_DIR;
const PAGES_PATH = path.join(DATA_DIR, 'pages.json');
const INDEX_PATH = path.join(DATA_DIR, 'index.json');
const BANGS_PATH = path.join(DATA_DIR, 'bangs.json');
const REGIONS_PATH = path.join(DATA_DIR, 'regions.json');
const QUEUE_PATH = path.join(DATA_DIR, 'queue.json');
const FTS_PATH = path.join(DATA_DIR, 'fts-index.db');

const { available: ftsAvailable, FtsIndex } = require('./fts-index');
let ftsIndex = null;
let ftsSynced = false;

function getFtsIndex() {
  if (!ftsAvailable()) return null;
  if (!ftsIndex) {
    try { ftsIndex = new FtsIndex(FTS_PATH); } catch (e) { console.error('[DB] FTS:', e && e.message); ftsIndex = null; }
  }
  return ftsIndex;
}

function closeFtsIndex() {
  try { if (ftsIndex) ftsIndex.close(); } catch { /* ignore */ }
  ftsIndex = null;
  ftsSynced = false;
}

function syncFts() {
  const idx = getFtsIndex();
  if (!idx || ftsSynced) return;
  ftsSynced = true;
  try {
    const pages = Object.values(pagesIndex);
    if (idx.count() !== pages.length) idx.syncAll(pages);
    console.log(`[DB] FTS5: ${idx.count()} документов`);
  } catch (e) { console.error('[DB] FTS sync:', e && e.message); }
}

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// --- Вспомогательные функции чтения/записи JSON ---
function readJson(file, def) {
  try {
    if (!fs.existsSync(file)) return def;
    const raw = fs.readFileSync(file, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return def;
  }
}
function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// --- Страницы ---
let pagesIndex = {}; // url -> page object
let termIndex = {};  // term -> [{url, tf}]
let bangs = [];
let regions = [];
let crawlQueue = [];

function load() {
  if (load._done) return;
  load._done = true;
  pagesIndex = readJson(PAGES_PATH, {});
  termIndex = readJson(INDEX_PATH, {});
  bangs = readJson(BANGS_PATH, []);
  regions = readJson(REGIONS_PATH, []);
  crawlQueue = readJson(QUEUE_PATH, []);

  // Инициализацияbang и регионов если пусто
  if (bangs.length === 0) {
    bangs = [
      { bang: '!g', url_template: 'https://www.google.com/search?q=__QUERY__', description: 'Google Search', enabled: 1 },
      { bang: '!y', url_template: 'https://yandex.ru/search/?text=__QUERY__', description: 'Яндекс Поиск', enabled: 1 },
      { bang: '!b', url_template: 'https://www.bing.com/search?q=__QUERY__', description: 'Bing Search', enabled: 1 },
      { bang: '!ddg', url_template: 'https://duckduckgo.com/?q=__QUERY__', description: 'DuckDuckGo Search', enabled: 1 },
      { bang: '!w', url_template: 'https://ru.wikipedia.org/w/index.php?search=__QUERY__', description: 'Википедия', enabled: 1 },
      { bang: '!git', url_template: 'https://github.com/search?q=__QUERY__&type=repositories', description: 'GitHub', enabled: 1 },
      { bang: '!yt', url_template: 'https://www.youtube.com/results?search_query=__QUERY__', description: 'YouTube', enabled: 1 },
      { bang: '!tor', url_template: 'https://duckduckgo.com/?q=__QUERY__', description: 'Поиск через Tor', enabled: 1 },
    ];
    writeJson(BANGS_PATH, bangs);
  }
  if (regions.length === 0) {
    regions = [
      { code: 'ru', name: 'Россия', tld: 'ru', lang: 'ru-RU' },
      { code: 'ua', name: 'Украина', tld: 'ua', lang: 'uk-UA' },
      { code: 'kz', name: 'Казахстан', tld: 'kz', lang: 'kk-KZ' },
      { code: 'by', name: 'Беларусь', tld: 'by', lang: 'be-BY' },
      { code: 'world', name: 'Мир', tld: 'com', lang: 'en-US' },
    ];
    writeJson(REGIONS_PATH, regions);
  }
  console.log(`[DB] Загружено: ${Object.keys(pagesIndex).length} страниц, ${Object.keys(termIndex).length} термов`);
  syncFts();
}

function save() {
  writeJson(PAGES_PATH, pagesIndex);
  writeJson(INDEX_PATH, termIndex);
  writeJson(BANGS_PATH, bangs);
  writeJson(REGIONS_PATH, regions);
  writeJson(QUEUE_PATH, crawlQueue);
}

function getAllPages() {
  return Object.values(pagesIndex);
}

function getPage(url) {
  return pagesIndex[url];
}

function upsertPage(page) {
  pagesIndex[page.url] = page;
  const idx = getFtsIndex();
  if (idx) { try { idx.upsert(page); } catch { /* ignore */ } }
}

function removePage(url) {
  delete pagesIndex[url];
  const idx = getFtsIndex();
  if (idx) { try { idx.remove(url); } catch { /* ignore */ } }
}

function getTermIndex() {
  return termIndex;
}

function setTermIndex(index) {
  termIndex = index;
}

function getBangs() {
  return bangs.filter(b => b.enabled);
}

function getRegions() {
  return regions;
}

function getCrawlQueue() {
  return crawlQueue;
}

function setCrawlQueue(queue) {
  crawlQueue = queue;
}

function addToQueue(url, depth) {
  if (!crawlQueue.find(q => q.url === url)) {
    crawlQueue.push({ url, depth, status: 'pending', attempts: 0 });
  }
}

module.exports = {
  load, save,
  getAllPages, getPage, upsertPage, removePage,
  getTermIndex, setTermIndex,
  getBangs, getRegions,
  getCrawlQueue, setCrawlQueue, addToQueue,
  getFtsIndex, closeFtsIndex,
  PAGES_PATH, INDEX_PATH, BANGS_PATH, REGIONS_PATH, QUEUE_PATH, FTS_PATH,
};

// Авто-загрузка данных
load();
