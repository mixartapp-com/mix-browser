/**
 * MIX Search — Связанные запросы ("Люди также ищут")
 * Генерация похожих запросов на основе термов в индексе и частоты со-occurrence
 */

const { getAllPages, getTermIndex } = require('./database');
const config = require('./config');

function tokenize(text) {
  if (!text) return [];
  const lower = text.toLowerCase();
  const words = lower.match(/[а-яёa-z0-9]+/g) || [];
  return words.filter(w => w.length >= 2);
}

function getRelatedSearches(query, limit = 8) {
  const words = tokenize(query);
  if (words.length === 0) return [];

  const termIndex = getTermIndex();
  const pages = getAllPages();
  const relatedScores = {};

  // Находим страницы, содержащие термы запроса
  const matchingPages = new Set();
  for (const word of words) {
    const entries = termIndex[word] || [];
    for (const entry of entries) {
      matchingPages.add(entry.url);
    }
  }

  // Собираем все термы с этих страниц (исключая термы запроса)
  const queryTerms = new Set(words);
  for (const url of matchingPages) {
    const page = pages.find(p => p.url === url) || {};
    const fullText = `${page.title || ''} ${page.description || ''} ${page.content || ''}`;
    const pageTerms = tokenize(fullText);
    for (const term of pageTerms) {
      if (queryTerms.has(term)) continue;
      relatedScores[term] = (relatedScores[term] || 0) + 1;
    }
  }

  // Сортируем по частоте
  const sorted = Object.entries(relatedScores)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([term, count]) => ({ term, count }));

  return sorted;
}

function getTrendingQueries(limit = 10) {
  // Аналитика из лога запросов (если есть)
  const fs = require('node:fs');
  const path = require('node:path');
  const analyticsPath = path.join(__dirname, 'data', 'analytics.json');
  let queries = [];

  try {
    if (fs.existsSync(analyticsPath)) {
      const data = JSON.parse(fs.readFileSync(analyticsPath, 'utf-8'));
      queries = data.queries || [];
    }
  } catch {}

  // Сортировка по количеству запросов
  return queries
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map(q => ({ query: q.query, count: q.count }));
}

function recordQuery(query) {
  const fs = require('node:fs');
  const path = require('node:path');
  const dataDir = path.join(__dirname, 'data');
  const analyticsPath = path.join(dataDir, 'analytics.json');

  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

  let data = { queries: [], totalSearches: 0, lastUpdated: Date.now() };
  try {
    if (fs.existsSync(analyticsPath)) {
      data = JSON.parse(fs.readFileSync(analyticsPath, 'utf-8'));
    }
  } catch {}

  const q = query.trim().toLowerCase();
  if (!q) return;

  const existing = data.queries.find(item => item.query === q);
  if (existing) {
    existing.count += 1;
    existing.lastSeen = Date.now();
  } else {
    data.queries.push({ query: q, count: 1, firstSeen: Date.now(), lastSeen: Date.now() });
  }

  data.totalSearches += 1;
  data.lastUpdated = Date.now();

  try {
    fs.writeFileSync(analyticsPath, JSON.stringify(data, null, 2));
  } catch (e) {
    console.warn('[ANALYTICS] Не удалось записать аналитику:', e.message);
  }
}

module.exports = { getRelatedSearches, getTrendingQueries, recordQuery };