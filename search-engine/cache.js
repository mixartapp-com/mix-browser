/**
 * MIX Search — Кэш результатов поиска с TTL
 * В памяти с ограничением по количеству записей и временем жизни
 */

const config = require('./config');

class SearchCache {
  constructor() {
    this.entries = new Map(); // key -> { data, expiry }
    this.maxEntries = config.CACHE_MAX_ENTRIES || 1000;
    this.ttlMs = config.CACHE_TTL_MS || 5 * 60 * 1000;
    this.enabled = config.CACHE_ENABLED !== false;
  }

  _makeKey(query, region, limit, offset, safe, filtersKey) {
    return `${query}|${region || 'default'}|${limit || 10}|${offset || 0}|${safe || 'moderate'}|${filtersKey || ''}`;
  }

  get(query, region, limit, offset, safe, filtersKey) {
    if (!this.enabled) return null;
    const key = this._makeKey(query, region, limit, offset, safe, filtersKey);
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiry) {
      this.entries.delete(key);
      return null;
    }
    return entry.data;
  }

  set(query, region, limit, offset, safe, data, filtersKey) {
    if (!this.enabled) return;
    const key = this._makeKey(query, region, limit, offset, safe, filtersKey);

    // Если кэш переполнен, удаляем сарующую запись
    if (this.entries.size >= this.maxEntries && !this.entries.has(key)) {
      const firstKey = this.entries.keys().next().value;
      this.entries.delete(firstKey);
    }

    this.entries.set(key, {
      data,
      expiry: Date.now() + this.ttlMs,
    });
  }

  clear() {
    this.entries.clear();
  }

  stats() {
    return {
      enabled: this.enabled,
      entries: this.entries.size,
      maxEntries: this.maxEntries,
      ttlMs: this.ttlMs,
    };
  }
}

const searchCache = new SearchCache();
module.exports = { SearchCache, searchCache };