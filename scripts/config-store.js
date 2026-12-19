'use strict';

// Минимальное хранилище конфигурации с API electron-store (get/set/has/delete/store).
// Замена electron-store: версия 12 — чистый ESM, а main-процесс у нас CommonJS.
// Файл и формат те же, что у electron-store/conf: <userData>/config.json (JSON),
// поэтому существующие пользовательские настройки читаются без миграции.

const fs = require('node:fs');
const path = require('node:path');

class ConfigStore {
  constructor(options = {}) {
    if (options.path) {
      this.path = options.path;
    } else {
      const { app } = require('electron');
      this.path = path.join(app.getPath('userData'), 'config.json');
    }
    this._data = this._load();
  }

  _load() {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.path, 'utf8'));
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  _save() {
    try {
      fs.mkdirSync(path.dirname(this.path), { recursive: true });
      const tmp = this.path + '.tmp-' + process.pid;
      fs.writeFileSync(tmp, JSON.stringify(this._data, null, '\t'));
      fs.renameSync(tmp, this.path);
    } catch (e) {
      console.error('[config-store] save failed:', e && e.message);
    }
  }

  get(key, defaultValue) {
    if (key === undefined) return { ...this._data };
    let cur = this._data;
    for (const part of String(key).split('.')) {
      if (!cur || typeof cur !== 'object' || !(part in cur)) return defaultValue;
      cur = cur[part];
    }
    return cur === undefined ? defaultValue : cur;
  }

  set(key, value) {
    if (key && typeof key === 'object') {
      Object.assign(this._data, key);
      this._save();
      return;
    }
    const parts = String(key).split('.');
    let cur = this._data;
    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (!cur[part] || typeof cur[part] !== 'object') cur[part] = {};
      cur = cur[part];
    }
    cur[parts[parts.length - 1]] = value;
    this._save();
  }

  has(key) {
    return this.get(key, undefined) !== undefined;
  }

  delete(key) {
    const parts = String(key).split('.');
    let cur = this._data;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur || typeof cur !== 'object') return;
      cur = cur[parts[i]];
    }
    if (cur && typeof cur === 'object') {
      delete cur[parts[parts.length - 1]];
      this._save();
    }
  }

  clear() {
    this._data = {};
    this._save();
  }

  get store() {
    return this._data;
  }

  set store(value) {
    this._data = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    this._save();
  }
}

module.exports = ConfigStore;
