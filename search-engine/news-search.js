/**
 * MIX Search — Поиск по новостям
 * Новостные источники, сортировка по дате индексации
 */

const { getAllPages } = require('./database');
const config = require('./config');

const NEWS_KEYWORDS = [
  'новост', 'news', 'пост', 'article', 'стать', 'опубликован', 'опубликовано',
  'breaking', 'свеж', 'сегодня', 'вчера', 'релиз', 'релиз',
];

function isNewsPage(page) {
  const text = `${page.title || ''} ${page.description || ''} ${page.content || ''}`.toLowerCase();
  const url = (page.url || '').toLowerCase();
  const newsSignals = [...NEWS_KEYWORDS, '/news', '/novosti', '/articles', '/publications', '/blog'];
  return newsSignals.some(s => text.includes(s) || url.includes(s));
}

function searchNews(query, options = {}) {
  const t0 = Date.now();
  const {
    region = config.DEFAULT_REGION,
    limit = 20,
    offset = 0,
    safe = config.SAFE_SEARCH_DEFAULT || 'moderate',
    dateFrom = null,
    dateTo = null,
    category = null,
  } = options;

  const pages = getAllPages();
  const newsPages = pages.filter(p => isNewsPage(p));

  let filtered = newsPages.filter(p => {
    if (region !== 'world' && p.region && p.region !== region) return false;
    return true;
  });

  if (dateFrom || dateTo) {
    const fromMs = dateFrom ? new Date(dateFrom).getTime() : 0;
    const toMs = dateTo ? new Date(dateTo).getTime() : Date.now();
    filtered = filtered.filter(p => {
      const crawled = p.crawled_at || 0;
      return crawled >= fromMs && crawled <= toMs;
    });
  }

  if (category) {
    const c = category.toLowerCase();
    filtered = filtered.filter(p =>
      `${p.title || ''} ${p.url || ''}`.toLowerCase().includes(c)
    );
  }

  if (safe === 'strict') {
    filtered = filtered.filter(p => {
      const text = `${p.title || ''} ${p.description || ''}`.toLowerCase();
      const adultSignals = ['porno', 'porn', 'xxx', 'sex', 'эротик'];
      return !adultSignals.some(s => text.includes(s));
    });
  }

  if (query && query.trim().length > 0) {
    const q = query.toLowerCase();
    filtered = filtered.filter(p =>
      `${p.title || ''} ${p.description || ''} ${p.content || ''}`.toLowerCase().includes(q)
    );
  }

  filtered.sort((a, b) => (b.crawled_at || 0) - (a.crawled_at || 0));

  const total = filtered.length;
  const paginated = filtered.slice(offset, offset + limit).map(p => ({
    url: p.url,
    title: p.title || 'Без названия',
    description: p.description || '',
    domain: p.domain || '',
    region: p.region || region,
    crawled_at: p.crawled_at || 0,
    category: category || 'news',
  }));

  return {
    query,
    region,
    total,
    results: paginated,
    offset,
    limit,
    safe,
    searchTimeMs: Date.now() - t0,
  };
}

function getNewsCategories() {
  const pages = getAllPages();
  const categories = {};
  for (const page of pages) {
    if (!isNewsPage(page)) continue;
    const url = page.url || '';
    const path = url.split('/').slice(3, 4)[0] || 'general';
    categories[path] = (categories[path] || 0) + 1;
  }
  return Object.entries(categories).map(([cat, count]) => ({ category: cat, count })).sort((a, b) => b.count - a.count);
}

module.exports = { searchNews, getNewsCategories, isNewsPage };