// FTS5-индекс на node:sqlite (Electron/Node 22+). Если модуль недоступен,
// вызывающая сторона продолжает работать на JSON-индексе.
let DatabaseSync = null;
try { ({ DatabaseSync } = require('node:sqlite')); } catch { DatabaseSync = null; }

function available() { return !!DatabaseSync; }

class FtsIndex {
  constructor(dbPath) {
    if (!DatabaseSync) throw new Error('sqlite-unavailable');
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS docs (
        url TEXT PRIMARY KEY,
        title TEXT,
        description TEXT,
        content TEXT,
        word_count INTEGER,
        region TEXT
      );
      CREATE VIRTUAL TABLE IF NOT EXISTS docs_fts USING fts5(
        title, description, content,
        content='docs', content_rowid='rowid', tokenize='unicode61'
      );
      CREATE TRIGGER IF NOT EXISTS docs_ai AFTER INSERT ON docs BEGIN
        INSERT INTO docs_fts(rowid, title, description, content) VALUES (new.rowid, new.title, new.description, new.content);
      END;
      CREATE TRIGGER IF NOT EXISTS docs_ad AFTER DELETE ON docs BEGIN
        INSERT INTO docs_fts(docs_fts, rowid, title, description, content) VALUES ('delete', old.rowid, old.title, old.description, old.content);
      END;
      CREATE TRIGGER IF NOT EXISTS docs_au AFTER UPDATE ON docs BEGIN
        INSERT INTO docs_fts(docs_fts, rowid, title, description, content) VALUES ('delete', old.rowid, old.title, old.description, old.content);
        INSERT INTO docs_fts(rowid, title, description, content) VALUES (new.rowid, new.title, new.description, new.content);
      END;
    `);
    this._upsert = this.db.prepare(`
      INSERT INTO docs(url, title, description, content, word_count, region) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(url) DO UPDATE SET
        title = excluded.title, description = excluded.description,
        content = excluded.content, word_count = excluded.word_count, region = excluded.region
    `);
    this._remove = this.db.prepare('DELETE FROM docs WHERE url = ?');
    this._count = this.db.prepare('SELECT COUNT(*) AS n FROM docs');
    this._search = this.db.prepare(`
      SELECT d.url, d.title, d.description, d.region, d.word_count,
             -bm25(docs_fts, 8.0, 4.0, 1.0) AS score
      FROM docs_fts JOIN docs d ON d.rowid = docs_fts.rowid
      WHERE docs_fts MATCH ?
      ORDER BY bm25(docs_fts, 8.0, 4.0, 1.0) ASC
      LIMIT ?
    `);
  }

  upsert(page) {
    if (!page || !page.url) return;
    this._upsert.run(
      String(page.url),
      String(page.title || ''),
      String(page.description || ''),
      String(page.content || ''),
      Number(page.word_count) || 0,
      String(page.region || '')
    );
  }

  remove(url) { this._remove.run(String(url)); }

  count() {
    try { return this._count.get().n; } catch { return 0; }
  }

  syncAll(pages) {
    this.db.exec('BEGIN');
    try {
      for (const p of pages || []) this.upsert(p);
      this.db.exec('COMMIT');
    } catch (e) {
      try { this.db.exec('ROLLBACK'); } catch { /* ignore */ }
      throw e;
    }
  }

  search(terms, limit = 500) {
    const list = (terms || [])
      .map((t) => String(t || '').replace(/["'*()]/g, ' ').trim())
      .filter(Boolean);
    if (!list.length) return [];
    // OR для полноты, релевантность решает bm25().
    const query = list.map((t) => '"' + t + '"').join(' OR ');
    const max = Math.max(1, Math.min(Number(limit) || 500, 2000));
    return this._search.all(query, max);
  }

  close() { try { this.db.close(); } catch { /* ignore */ } }
}

module.exports = { available, FtsIndex };
