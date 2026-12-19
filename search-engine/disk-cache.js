/**
 * MIX Search — Персистентный кэш на диске
 * Кэш результатов поиска с TTL, сохранение в JSON-файлы
 */

const fs = require('node:fs');
const path = require('node:path');
const config = require('./config');

class DiskCache {
  constructor() {
    this.cacheDir = path.join(config.DATA_DIR, 'cache-disk');
    this.enabled = config.CACHE_ENABLED !== false;
    this.ttlMs = config.CACHE_TTL_MS || 5 * 60 * 1000;
    this.maxEntries = config.CACHE_MAX_ENTRIES || 1000;

    if (this.enabled && !fs.existsSync(this.cacheDir)) {
      fs.mkdirSync(this.cacheDir, { recursive: true });
    }
  }

  _makeKey(query, region, limit, offset, safe, filtersKey) {
    const safeStr = Buffer.from(`${query}|${region}|${limit}|${offset}|${safe}|${filtersKey || ''}`).toString('base64url');
    return path.join(this.cacheDir, `${safeStr}.json`);
  }

  get(query, region, limit, offset, safe, filtersKey) {
    if (!this.enabled) return null;
    const file = this._makeKey(query, region, limit, offset, safe, filtersKey);
    try {
      if (!fs.existsSync(file)) return null;
      const raw = fs.readFileSync(file, 'utf-8');
      const entry = JSON.parse(raw);
      if (Date.now() > entry.expiry) {
        fs.unlinkSync(file);
        return null;
      }
      return entry.data;
    } catch {
      return null;
    }
  }

  set(query, region, limit, offset, safe, data, filtersKey) {
    if (!this.enabled) return;
    const file = this._makeKey(query, region, limit, offset, safe, filtersKey);
    try {
      // Очистка старых записей если превышен лимит
      this._enforceLimit();

      fs.writeFileSync(file, JSON.stringify({
        data,
        expiry: Date.now() + this.ttlMs,
        createdAt: Date.now(),
      }, null, 2));
    } catch (e) {
      console.warn('[DISK CACHE] Ошибка записи:', e.message);
    }
  }

  _enforceLimit() {
    try {
      const files = fs.readdirSync(this.cacheDir).filter(f => f.endsWith('.json'));
      if (files.length <= this.maxEntries) return;

      // Удаляем самые старые
      const withMtime = files.map(f => ({
        name: f,
        mtime: fs.statSync(path.join(this.cacheDir, f)).mtimeMs,
      }));
      withMtime.sort((a, b) => a.mtime - b.mtime);
      const toDelete = withMtime.slice(0, files.length - this.maxEntries);
      for (const f of toDelete) {
        try { fs.unlinkSync(path.join(this.cacheDir, f.name)); } catch {}
      }
    } catch {}
  }

  clear() {
    if (!this.enabled) return;
    try {
      const files = fs.readdirSync(this.cacheDir).filter(f => f.endsWith('.json'));
      for (const f of files) {
        try { fs.unlinkSync(path.join(this.cacheDir, f)); } catch {}
      }
    } catch {}
  }

  stats() {
    if (!this.enabled) return { enabled: false };
    try {
      const files = fs.readdirSync(this.cacheDir).filter(f => f.endsWith('.json'));
      let totalSize = 0;
      for (const f of files) {
        try { totalSize += fs.statSync(path.join(this.cacheDir, f)).size; } catch {}
      }
      return {
        enabled: true,
        entries: files.length,
        maxEntries: this.maxEntries,
        ttlMs: this.ttlMs,
        totalSizeBytes: totalSize,
      };
    } catch {
      return { enabled: true, entries: 0, maxEntries: this.maxEntries };
    }
  }
}

const diskCache = new DiskCache();
module.exports = { DiskCache, diskCache };