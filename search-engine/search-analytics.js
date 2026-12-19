/**
 * MIX Search — Аналитика поисковых запросов
 * Отслеживание популярных запросов, трендов, пустых результатов
 */

const fs = require('node:fs');
const path = require('node:path');
const config = require('./config');

const ANALYTICS_PATH = path.join(config.DATA_DIR, 'search-analytics.json');

class SearchAnalytics {
  constructor() {
    this.enabled = true;
    this.ensureDataDir();
  }

  ensureDataDir() {
    if (!fs.existsSync(config.DATA_DIR)) {
      fs.mkdirSync(config.DATA_DIR, { recursive: true });
    }
  }

  _read() {
    try {
      if (!fs.existsSync(ANALYTICS_PATH)) return { queries: [], totalSearches: 0, emptyResults: [], lastUpdated: Date.now() };
      return JSON.parse(fs.readFileSync(ANALYTICS_PATH, 'utf-8'));
    } catch {
      return { queries: [], totalSearches: 0, emptyResults: [], lastUpdated: Date.now() };
    }
  }

  _write(data) {
    try {
      data.lastUpdated = Date.now();
      fs.writeFileSync(ANALYTICS_PATH, JSON.stringify(data, null, 2));
    } catch (e) {
      console.warn('[ANALYTICS] Ошибка записи:', e.message);
    }
  }

  recordSearch(query, resultsCount, region, safe, ip = 'anonymous') {
    if (!query || !query.trim()) return;
    const q = query.trim().toLowerCase();
    const data = this._read();

    data.totalSearches += 1;

    const existing = data.queries.find(item => item.query === q);
    if (existing) {
      existing.count += 1;
      existing.lastSeen = Date.now();
      existing.avgResults = Math.round(((existing.avgResults || 0) * (existing.count - 1) + resultsCount) / existing.count);
    } else {
      data.queries.push({
        query: q,
        count: 1,
        firstSeen: Date.now(),
        lastSeen: Date.now(),
        avgResults: resultsCount,
      });
    }

    if (resultsCount === 0) {
      data.emptyResults = data.emptyResults || [];
      data.emptyResults.push({ query: q, timestamp: Date.now(), region, safe });
      // Оставляем только последние 1000 пустых результатов
      if (data.emptyResults.length > 1000) data.emptyResults = data.emptyResults.slice(-1000);
    }

    this._write(data);
  }

  getTrending(limit = 10) {
    const data = this._read();
    return data.queries
      .sort((a, b) => b.count - a.count)
      .slice(0, limit)
      .map(q => ({ query: q.query, count: q.count, avgResults: q.avgResults }));
  }

  getEmptyResults(limit = 20) {
    const data = this._read();
    return (data.emptyResults || [])
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, limit);
  }

  getStats() {
    const data = this._read();
    return {
      totalSearches: data.totalSearches || 0,
      uniqueQueries: data.queries ? data.queries.length : 0,
      emptyResultsCount: data.emptyResults ? data.emptyResults.length : 0,
      lastUpdated: data.lastUpdated || 0,
    };
  }

  // --- Клики по выдаче (неявная обратная связь для learning to rank) ---
  _clicksPath() { return config.RANKING.CLICKS_PATH || path.join(config.DATA_DIR, 'search-clicks.json'); }
  _readClicks() {
    try {
      const p = this._clicksPath();
      if (!fs.existsSync(p)) return [];
      const data = JSON.parse(fs.readFileSync(p, 'utf-8'));
      return Array.isArray(data) ? data : [];
    } catch { return []; }
  }

  recordClick({ query, url, position, results }) {
    let u;
    try { u = new URL(String(url || '')); } catch { return false; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const clicks = this._readClicks();
    clicks.push({
      query: String(query || '').trim().slice(0, 500),
      url: u.href,
      position: Math.max(0, Math.min(100, parseInt(position, 10) || 0)),
      at: Date.now(),
      // Снимок SERP: признаки конкурирующих результатов → негативы для обучения.
      results: (Array.isArray(results) ? results : []).slice(0, 30)
        .map((r) => ({ url: String((r && r.url) || ''), features: Array.isArray(r && r.features) ? r.features.slice(0, 8).map(Number) : [] }))
        .filter((r) => r.url && r.features.length >= 7),
    });
    while (clicks.length > 2000) clicks.shift();
    try {
      fs.mkdirSync(path.dirname(this._clicksPath()), { recursive: true });
      fs.writeFileSync(this._clicksPath(), JSON.stringify(clicks));
      return true;
    } catch { return false; }
  }

  getClicks(limit = 2000) { return this._readClicks().slice(-limit); }

  getCtr() {
    try { return require('./learning-to-rank').computeCtr(this.getClicks()); } catch { return {}; }
  }
}

const searchAnalytics = new SearchAnalytics();

// Middleware-функция для Express
function analyticsMiddleware(req, res, next) {
  const originalSend = res.send;
  res.send = function(body) {
    try {
      const data = typeof body === 'string' ? JSON.parse(body) : body;
      if (req.path === '/api/search' && data.query) {
        searchAnalytics.recordSearch(data.query, data.total || 0, data.region, data.safe);
      }
    } catch {}
    originalSend.call(this, body);
  };
  next();
}

module.exports = { SearchAnalytics, searchAnalytics, analyticsMiddleware };