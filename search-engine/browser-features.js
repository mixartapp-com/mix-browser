/**
 * MIX Search — Browser Features v1
 * Полноценная браузерная система:
 * - Password Manager (защищённый менеджер паролей)
 * - History (история навигации)
 * - Bookmarks (закладки с папками)
 * - Session Restore (восстановление сессии)
 * - Downloads (менеджер загрузок)
 * - Recent Searches (история поисковых запросов)
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const featuresConfig = {
  USER_DATA_DIR: process.env.MIX_USER_DATA_DIR || path.join(
    process.env.APPDATA || process.env.HOME || '/tmp',
    'MIX Browser',
    'userdata'
  ),
  MAX_HISTORY: 10000,
  MAX_BOOKMARKS: 100,
  MAX_PASSWORDS: 500,
};

// Ключ шифрования: уникальный для установки.
// - Переменная окружения MIX_ENCRYPTION_KEY задаёт ключ явно (портативные сборки).
// - Внутри Electron ключ хранится зашифрованным средствами ОС через safeStorage
//   (Windows DPAPI / macOS Keychain / Linux Secret Service), если доступно.
// - Иначе ключ хранится в `.pwdkey` с правами 0600; обратная совместимость.
// Инициализация ленивая: выполняется после app.whenReady(), а не при require.
const LEGACY_KEY = crypto.createHash('sha256').update('mix-browser-password-manager-v1').digest();

let _cachedKey = null;
let _vaultKey = null;

// --- Vault: ключ данных, обёрнутый master-паролем ---
// Файл vault.json содержит только зашифрованный ключ; без пароля данные не прочитать.
const SCRYPT_PARAMS = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const vaultPath = () => path.join(featuresConfig.USER_DATA_DIR, 'vault.json');

function readVault() { return readJson(vaultPath(), null); }
function vaultExists() { return !!readVault(); }
function writeVault(v) { writeJson(vaultPath(), v); }
function removeVault() { try { fs.rmSync(vaultPath(), { force: true }); } catch { /* ignore */ } }

function wrapDataKey(dataKey, passphrase) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const kek = crypto.scryptSync(String(passphrase), salt, 32, SCRYPT_PARAMS);
  const cipher = crypto.createCipheriv('aes-256-gcm', kek, iv);
  const wrapped = Buffer.concat([cipher.update(dataKey), cipher.final()]);
  return {
    v: 1,
    kdf: 'scrypt',
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    wrapped: wrapped.toString('base64'),
  };
}

function unwrapDataKey(vault, passphrase) {
  if (!vault || vault.v !== 1) throw new Error('no-vault');
  const kek = crypto.scryptSync(String(passphrase), Buffer.from(vault.salt, 'base64'), 32, {
    N: vault.N || SCRYPT_PARAMS.N,
    r: vault.r || SCRYPT_PARAMS.r,
    p: vault.p || SCRYPT_PARAMS.p,
    maxmem: SCRYPT_PARAMS.maxmem,
  });
  const decipher = crypto.createDecipheriv('aes-256-gcm', kek, Buffer.from(vault.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(vault.tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(vault.wrapped, 'base64')), decipher.final()]);
}

function setVaultKey(key) { _vaultKey = key; }
function clearVaultKey() { _vaultKey = null; }

// Сохраняет ключ в ОС-хранилище (или .pwdkey 0600) — для режима без master-пароля.
function storeOsKey(key) {
  const dir = featuresConfig.USER_DATA_DIR;
  const keyFile = path.join(dir, '.pwdkey');
  const encFile = path.join(dir, '.pwdkey.enc');
  fs.mkdirSync(dir, { recursive: true });
  const ss = electronSafeStorage();
  if (ss) {
    fs.writeFileSync(encFile, ss.encryptString(key.toString('hex')), { mode: 0o600 });
    try { fs.rmSync(keyFile, { force: true }); } catch { /* ignore */ }
    return true;
  }
  fs.writeFileSync(keyFile, key.toString('hex'), { mode: 0o600 });
  return true;
}

function removeOsKey() {
  for (const f of ['.pwdkey', '.pwdkey.enc']) {
    try { fs.rmSync(path.join(featuresConfig.USER_DATA_DIR, f), { force: true }); } catch { /* ignore */ }
  }
}

function electronSafeStorage() {
  try {
    if (!process.versions || !process.versions.electron) return null;
    const { app, safeStorage } = require('electron');
    if (!app || !app.isReady || !app.isReady()) return null;
    if (!safeStorage || typeof safeStorage.isEncryptionAvailable !== 'function') return null;
    if (!safeStorage.isEncryptionAvailable()) return null;
    return safeStorage;
  } catch {
    return null;
  }
}

function loadOrCreateKey() {
  if (process.env.MIX_ENCRYPTION_KEY) {
    return crypto.createHash('sha256').update(String(process.env.MIX_ENCRYPTION_KEY)).digest();
  }
  const keyFile = path.join(featuresConfig.USER_DATA_DIR, '.pwdkey');
  const encFile = path.join(featuresConfig.USER_DATA_DIR, '.pwdkey.enc');
  try {
    fs.mkdirSync(featuresConfig.USER_DATA_DIR, { recursive: true });
  } catch { /* ignore */ }

  // --- OS-защищённый ключ через Electron safeStorage ---
  const ss = electronSafeStorage();
  if (ss) {
    // 1) зашифрованный ключ уже сохранён
    if (fs.existsSync(encFile)) {
      try {
        const blob = fs.readFileSync(encFile);
        const hex = ss.decryptString(blob);
        if (/^[0-9a-f]{64}$/i.test(hex)) return Buffer.from(hex, 'hex');
      } catch { /* повреждённый blob — пересоздадим */ }
    }
    // 2) мигрируем старый открытый `.pwdkey` или создаём новый
    let key = null;
    if (fs.existsSync(keyFile)) {
      try {
        const hex = fs.readFileSync(keyFile, 'utf8').trim();
        if (/^[0-9a-f]{64}$/i.test(hex)) key = Buffer.from(hex, 'hex');
      } catch { /* ignore */ }
    }
    if (!key) key = crypto.randomBytes(32);
    try { fs.writeFileSync(encFile, ss.encryptString(key.toString('hex')), { mode: 0o600 }); } catch { /* ignore */ }
    // после миграции удаляем открытый файл ключа
    if (fs.existsSync(keyFile)) { try { fs.rmSync(keyFile, { force: true }); } catch { /* ignore */ } }
    return key;
  }

  // --- Откат: открытый `.pwdkey` с правами 0600 (или новый ключ) ---
  try {
    if (fs.existsSync(keyFile)) {
      const hex = fs.readFileSync(keyFile, 'utf8').trim();
      if (/^[0-9a-f]{64}$/i.test(hex)) return Buffer.from(hex, 'hex');
    }
    const key = crypto.randomBytes(32);
    fs.writeFileSync(keyFile, key.toString('hex'), { mode: 0o600 });
    try { fs.chmodSync(keyFile, 0o600); } catch { /* windows */ }
    return key;
  } catch {
    return LEGACY_KEY;
  }
}

function getKey() {
  // При наличии vault ключ доступен только после разблокировки master-паролем.
  if (vaultExists()) {
    if (!_vaultKey) throw new Error('vault-locked');
    return _vaultKey;
  }
  if (!_cachedKey) _cachedKey = loadOrCreateKey();
  return _cachedKey;
}

// --- Утилиты ---

function readJson(file, def) {
  try {
    if (!fs.existsSync(file)) return def;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return def;
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
  // Пользовательские данные (пароли, история, закладки) не должны быть
  // доступны другим локальным пользователям. На Windows chmod ограничен, но безвреден.
  try { fs.chmodSync(file, 0o600); } catch { /* ignore */ }
}

function encryptValue(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  return {
    v: 2,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    encrypted: encrypted.toString('base64'),
  };
}

function decryptValue(encryptedObj) {
  if (!encryptedObj || typeof encryptedObj !== 'object') return null;
  try {
    if (encryptedObj.v === 2 && encryptedObj.tag) {
      const iv = Buffer.from(encryptedObj.iv, 'base64');
      const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), iv);
      decipher.setAuthTag(Buffer.from(encryptedObj.tag, 'base64'));
      return Buffer.concat([decipher.update(encryptedObj.encrypted, 'base64'), decipher.final()]).toString('utf8');
    }
    // legacy v1: AES-256-CBC со статическим ключом (миграция при следующем сохранении).
    const iv = Buffer.from(encryptedObj.iv, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-cbc', LEGACY_KEY, iv);
    return Buffer.concat([decipher.update(encryptedObj.encrypted, 'base64'), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

// --- Password Manager ---

class PasswordManager {
  constructor() {
    this.data = readJson(path.join(featuresConfig.USER_DATA_DIR, 'passwords.json'), []);
    // Однократная миграция: сохраняем оценку сложности, чтобы не расшифровывать
    // все пароли при каждом открытии списка.
    for (const p of this.data) {
      if (!p.strength && p.encrypted) {
        try { p.strength = this.checkStrength(decryptValue(p.encrypted)); } catch { /* ignore */ }
      }
    }
    this.save();
  }

  getSitePasswords(origin) {
    return this.data.filter(p => p.origin === origin);
  }

  getPassword(origin, username) {
    const entry = this.data.find(p => p.origin === origin && p.username === username);
    return entry ? decryptValue(entry.encrypted) : null;
  }

  setPassword(origin, username, password, metadata = {}) {
    const index = this.data.findIndex(p => p.origin === origin && p.username === username);
    const entry = {
      origin,
      username,
      encrypted: encryptValue(password),
      createdAt: metadata.createdAt || Date.now(),
      updatedAt: Date.now(),
      isProtected: true, // Обязательная аутентификация для просмотра в состоянии "lock"
      favicon: metadata.favicon || null,
      siteName: metadata.siteName || origin,
      strength: this.checkStrength(password),
    };

    if (index >= 0) {
      this.data[index] = entry;
    } else {
      this.data.push(entry);
      if (this.data.length > featuresConfig.MAX_PASSWORDS) {
        this.data = this.data.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, featuresConfig.MAX_PASSWORDS);
      }
    }

    this.save();
    return { success: true, entry };
  }

  deletePassword(origin, username) {
    this.data = this.data.filter(p => !(p.origin === origin && p.username === username));
    this.save();
  }

  listPasswords() {
    return this.data.map(p => ({
      origin: p.origin,
      username: p.username,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      favicon: p.favicon,
      siteName: p.siteName,
      // Оценка хранится в записи: не расшифровываем пароли ради отображения списка.
      strength: p.strength || 'weak',
    }));
  }

  checkStrength(password) {
    if (!password) return 'weak';
    if (password.length >= 12 && /[a-z]/.test(password) && /[A-Z]/.test(password) && /[0-9]/.test(password)) {
      return 'strong';
    }
    if (password.length >= 8 && (/[a-z]/.test(password) || /[A-Z]/.test(password)) && /[0-9]/.test(password)) {
      return 'medium';
    }
    return 'weak';
  }

  generateSecurePassword(length = 16) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    let out = '';
    // randomInt без смещения, в отличие от randomBytes % length.
    for (let i = 0; i < length; i++) out += chars[crypto.randomInt(0, chars.length)];
    return out;
  }

  // После разблокировки перешифровываем legacy CBC-записи текущим ключом.
  migrateLegacyEntries() {
    let changed = false;
    for (const p of this.data) {
      if (p.encrypted && p.encrypted.v !== 2) {
        const plain = decryptValue(p.encrypted);
        if (plain !== null) {
          p.encrypted = encryptValue(plain);
          p.strength = this.checkStrength(plain);
          changed = true;
        }
      }
    }
    if (changed) this.save();
    return changed;
  }

  save() {
    writeJson(path.join(featuresConfig.USER_DATA_DIR, 'passwords.json'), this.data);
  }
}

// --- Secure notes (часть «кошелька»: заметки шифруются тем же ключом) ---
class NoteManager {
  constructor() {
    this.data = readJson(path.join(featuresConfig.USER_DATA_DIR, 'notes.json'), []);
  }

  listNotes() {
    return this.data.map((n) => ({ id: n.id, title: n.title, createdAt: n.createdAt, updatedAt: n.updatedAt }));
  }

  getNote(id) {
    const n = this.data.find((x) => x.id === id);
    return n ? decryptValue(n.encrypted) : null;
  }

  setNote(id, title, content) {
    const now = Date.now();
    let n = id ? this.data.find((x) => x.id === id) : null;
    if (!n) {
      n = { id: 'n-' + now.toString(36) + '-' + crypto.randomBytes(3).toString('hex'), createdAt: now };
      this.data.unshift(n);
    }
    n.title = String(title || 'Заметка').slice(0, 120);
    n.encrypted = encryptValue(String(content || ''));
    n.updatedAt = now;
    this.save();
    return { success: true, id: n.id };
  }

  deleteNote(id) {
    this.data = this.data.filter((x) => x.id !== id);
    this.save();
  }

  save() { writeJson(path.join(featuresConfig.USER_DATA_DIR, 'notes.json'), this.data); }
}

// --- TOTP-секреты (одноразовые коды) ---
class OtpManager {
  constructor() {
    this.data = readJson(path.join(featuresConfig.USER_DATA_DIR, 'otp.json'), []);
  }

  list() {
    return this.data.map((o) => ({
      id: o.id,
      issuer: o.issuer,
      account: o.account,
      secret: decryptValue(o.encrypted),
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
    }));
  }

  set(id, issuer, account, secret) {
    const now = Date.now();
    let o = id ? this.data.find((x) => x.id === id) : null;
    if (!o) {
      o = { id: 'o-' + now.toString(36) + '-' + crypto.randomBytes(3).toString('hex'), createdAt: now };
      this.data.unshift(o);
    }
    o.issuer = String(issuer || 'TOTP').slice(0, 80);
    o.account = String(account || '').slice(0, 120);
    const clean = String(secret || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
    if (clean) o.encrypted = encryptValue(clean);
    o.updatedAt = now;
    this.save();
    return { success: true, id: o.id };
  }

  delete(id) { this.data = this.data.filter((x) => x.id !== id); this.save(); }

  save() { writeJson(path.join(featuresConfig.USER_DATA_DIR, 'otp.json'), this.data); }
}

// --- History ---

class BrowserHistory {
  constructor() {
    this.data = readJson(path.join(featuresConfig.USER_DATA_DIR, 'history.json'), []);
    this._saveTimer = null;
  }

  addVisit(url, title, durationMs = 0) {
    try {
      const parsed = new URL(url);
      if (!parsed.protocol.startsWith('http')) return;
      const now = Date.now();
      const hostname = parsed.hostname;

      // Если есть существующая запись — обновляем lastVisit и totalDuration
      const existing = this.data.find(h => h.url === url);
      if (existing) {
        existing.visitCount++;
        existing.lastVisit = now;
        existing.totalDuration += durationMs;
        existing.title = existing.title || title;
      } else {
        this.data.push({
          url,
          title: title || parsed.hostname,
          domain: hostname,
          visitCount: 1,
          firstVisit: now,
          lastVisit: now,
          totalDuration: durationMs,
        });
      }
    } catch {}
    this._scheduleSave();
  }

  search(query, limit = 50) {
    const q = query.toLowerCase();
    return this.data
      .filter(h => h.url.toLowerCase().includes(q) || h.title.toLowerCase().includes(q))
      .sort((a, b) => b.lastVisit - a.lastVisit)
      .slice(0, limit);
  }

  getByDomain(domain, limit = 20) {
    return this.data.filter(h => h.domain === domain).sort((a, b) => b.lastVisit - a.lastVisit).slice(0, limit);
  }

  getTopDomains(limit = 20) {
    const domainCounts = {};
    for (const h of this.data) {
      domainCounts[h.domain] = (domainCounts[h.domain] || 0) + 1;
    }
    return Object.entries(domainCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([domain, count]) => ({ domain, count }));
  }

  getRecent(limit = 50) {
    return this.data.sort((a, b) => b.lastVisit - a.lastVisit).slice(0, limit);
  }

  getFrequentlyVisited(limit = 20) {
    return this.data.sort((a, b) => b.visitCount - a.visitCount).slice(0, limit);
  }

  getStats() {
    const totalVisits = this.data.reduce((sum, h) => sum + h.visitCount, 0);
    const totalTime = this.data.reduce((sum, h) => sum + (h.totalDuration || 0), 0);
    return {
      totalEntries: this.data.length,
      totalVisits,
      totalTimeMs: totalTime,
      topDomains: this.getTopDomains(10),
    };
  }

  clear() {
    this.data = [];
    this.save();
  }

  // Импорт: добавить/обновить запись истории из внешнего файла (сохраняет даты и количество визитов)
  importEntry(entry) {
    try {
      if (!entry || typeof entry !== 'object' || !entry.url) return { ok: false };
      const parsed = new URL(entry.url);
      if (!parsed.protocol.startsWith('http')) return { ok: false };
      const now = Date.now();
      const existing = this.data.find((h) => h.url === entry.url);
      const title = entry.title || parsed.hostname;
      const lastVisit = entry.lastVisit || now;
      const firstVisit = entry.firstVisit || (existing ? existing.firstVisit : now);
      const visitCount = (existing ? existing.visitCount || 0 : 0) + (entry.visitCount || 1);
      const totalDuration = (existing ? existing.totalDuration || 0 : 0) + (entry.totalDuration || 0);
      if (existing) {
        existing.title = existing.title || title;
        existing.visitCount = visitCount;
        existing.firstVisit = firstVisit;
        existing.lastVisit = Math.max(existing.lastVisit || 0, lastVisit);
        existing.totalDuration = totalDuration;
      } else {
        this.data.push({
          url: entry.url,
          title,
          domain: parsed.hostname,
          visitCount,
          firstVisit,
          lastVisit,
          totalDuration,
        });
      }
      this._scheduleSave();
      return { ok: true };
    } catch { return { ok: false }; }
  }

  removeEntry(url) {
    const idx = this.data.findIndex((h) => h.url === url);
    if (idx >= 0) { this.data.splice(idx, 1); this._scheduleSave(); return true; }
    return false;
  }

  // Удаление диапазона по lastVisit: [from, to); to=null/undefined — без верхней границы.
  removeRange(from, to) {
    const f = Number(from) || 0;
    const t = (to === null || to === undefined) ? Infinity : Number(to);
    const before = this.data.length;
    this.data = this.data.filter((h) => {
      const ts = Number(h.lastVisit) || 0;
      return ts < f || ts >= t;
    });
    const removed = before - this.data.length;
    if (removed) this._scheduleSave();
    return removed;
  }

  _scheduleSave() {
    if (this._saveTimer) clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => this.save(), 1000);
  }

  save() {
    writeJson(path.join(featuresConfig.USER_DATA_DIR, 'history.json'), this.data);
  }
}

// --- Bookmarks ---

class BrowserBookmarks {
  constructor() {
    this.data = readJson(path.join(featuresConfig.USER_DATA_DIR, 'bookmarks.json'), {
      root: {
        title: 'Bookmarks',
        id: 'root',
        children: [],
      },
    });
    this.save();
  }

  getAll() {
    return this.data.root.children;
  }

  findByUrl(url) {
    const stack = [this.data.root];
    while (stack.length) {
      const node = stack.pop();
      if (node.children) stack.push(...node.children);
      if (node.url && node.url === url) return node;
    }
    return null;
  }

  addBookmark(url, title, folderId = 'root') {
    const parent = this._findFolder(folderId);
    if (!parent) return null;

    // Проверяем дубликат
    const existing = this.findByUrl(url);
    if (existing) return { success: false, reason: 'already_exists' };

    const bookmark = {
      id: crypto.randomBytes(8).toString('hex'),
      url,
      title: title || new URL(url).hostname,
      dateAdded: Date.now(),
      order: parent.children.length,
    };

    parent.children.push(bookmark);
    this.save();
    return { success: true, bookmark };
  }

  createFolder(name, parentId = 'root') {
    const parent = this._findFolder(parentId);
    if (!parent) return null;

    const folder = {
      id: crypto.randomBytes(8).toString('hex'),
      title: name,
      isFolder: true,
      dateCreated: Date.now(),
      children: [],
    };

    parent.children.push(folder);
    this.save();
    return folder;
  }

  removeBookmark(id) {
    this._removeById(id);
    this.save();
  }

  moveToFolder(id, folderId) {
    const item = this._findById(id);
    if (!item) return false;

    this._removeById(id);
    const folder = this._findFolder(folderId);
    if (folder) {
      folder.children.push(item);
      this.save();
      return true;
    }
    return false;
  }

  toggleFolder(folderId) {
    const folder = this._findById(folderId);
    if (folder) {
      folder.expanded = !folder.expanded;
      this.save();
    }
  }

  search(query) {
    const q = query.toLowerCase();
    const results = [];
    this._searchRecursive(this.data.root, q, results);
    return results;
  }

  _searchRecursive(folder, query, results) {
    for (const child of folder.children) {
      if (child.isFolder) {
        if (child.title.toLowerCase().includes(query)) {
          results.push({ ...child, isFolder: true });
        }
        this._searchRecursive(child, query, results);
      } else {
        if (child.title.toLowerCase().includes(query) || child.url.toLowerCase().includes(query)) {
          results.push(child);
        }
      }
    }
  }

  _removeById(id, parent = this.data.root) {
    const idx = parent.children.findIndex(c => c.id === id);
    if (idx >= 0) {
      parent.children.splice(idx, 1);
      return true;
    }
    for (const child of parent.children) {
      if (child.isFolder && this._removeById(id, child)) return true;
    }
    return false;
  }

  _findById(id, parent = this.data.root) {
    for (const child of parent.children) {
      if (child.id === id) return child;
      if (child.isFolder) {
        const found = this._findById(id, child);
        if (found) return found;
      }
    }
    return null;
  }

  _findFolder(id, parent = this.data.root) {
    if (id === 'root') return parent;
    for (const child of parent.children) {
      if (child.id === id) return child;
      if (child.isFolder) {
        const found = this._findFolder(id, child);
        if (found) return found;
      }
    }
    return parent;
  }

  save() {
    writeJson(path.join(featuresConfig.USER_DATA_DIR, 'bookmarks.json'), this.data);
  }
}

// --- Reading List («прочитать позже») ---

class ReadingList {
  constructor() {
    const raw = readJson(path.join(featuresConfig.USER_DATA_DIR, 'reading-list.json'), []);
    this.data = Array.isArray(raw) ? raw.filter((e) => e && typeof e.url === 'string') : [];
    this._saveTimer = null;
  }

  list() { return this.data.slice(); }

  has(url) { return this.data.some((e) => e.url === url); }

  add(url, title) {
    let parsed;
    try { parsed = new URL(url); } catch { return { ok: false, error: 'bad-url' }; }
    if (!/^https?:$/i.test(parsed.protocol)) return { ok: false, error: 'bad-url' };
    const existing = this.data.find((e) => e.url === url);
    if (existing) {
      existing.title = String(title || existing.title || parsed.hostname).slice(0, 300);
      existing.addedAt = Date.now();
      this._touch();
      return { ok: true, added: false, entry: existing };
    }
    const entry = {
      id: crypto.randomBytes(8).toString('hex'),
      url,
      title: String(title || parsed.hostname).slice(0, 300),
      addedAt: Date.now(),
    };
    this.data.unshift(entry);
    this._touch();
    return { ok: true, added: true, entry };
  }

  remove(idOrUrl) {
    const idx = this.data.findIndex((e) => e.id === idOrUrl || e.url === idOrUrl);
    if (idx < 0) return false;
    this.data.splice(idx, 1);
    this._touch();
    return true;
  }

  toggle(url, title) {
    if (this.has(url)) {
      this.remove(url);
      return { ok: true, inList: false };
    }
    const r = this.add(url, title);
    return { ...r, inList: r.ok === true };
  }

  clear() {
    this.data = [];
    this._touch();
  }

  _touch() {
    if (this._saveTimer) clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => this.save(), 500);
  }

  save() {
    writeJson(path.join(featuresConfig.USER_DATA_DIR, 'reading-list.json'), this.data);
  }
}

// --- Downloads ---

class DownloadManager {
  constructor() {
    this.downloads = readJson(path.join(featuresConfig.USER_DATA_DIR, 'downloads.json'), []);
    this.fs = require('node:fs');
  }

  addDownload(url, filename, size, ...args) {
    const id = crypto.randomBytes(8).toString('hex');
    const download = {
      id,
      url,
      filename: filename || new URL(url).pathname.split('/').pop(),
      size: size || 0,
      status: 'incomplete', // pending, downloading, complete, error
      progress: 0,
      downloadedAt: Date.now(),
      completedAt: null,
      sizeBytes: size || 0,
      totalBytes: null,
      savePath: null,
      paused: false,
    };
    this.downloads.push(download);
    this._save();
    return download;
  }

  getActiveDownloads() {
    return this.downloads.filter(d => d.status === 'incomplete' || d.status === 'downloading');
  }

  getCompletedDownloads(limit = 50) {
    return this.downloads
      .filter(d => d.status === 'complete')
      .sort((a, b) => b.completedAt - a.completedAt)
      .slice(0, limit);
  }

  updateProgress(id, percent, status) {
    const dl = this.downloads.find(d => d.id === id);
    if (dl) {
      dl.progress = Math.min(100, percent);
      if (status) dl.status = status;
      if (dl.status === 'complete' && !dl.completedAt) dl.completedAt = Date.now();
      this._save();
    }
  }

  setSavePath(id, savePath) {
    const dl = this.downloads.find(d => d.id === id);
    if (dl) { dl.savePath = savePath || null; this._save(); }
  }

  setPaused(id, paused) {
    const dl = this.downloads.find(d => d.id === id);
    if (dl) { dl.paused = !!paused; this._save(); }
  }

  getDownload(id) {
    return this.downloads.find(d => d.id === id) || null;
  }

  removeDownload(id) {
    this.downloads = this.downloads.filter(d => d.id !== id);
    this._save();
  }

  clearCompleted() {
    this.downloads = this.downloads.filter(d => d.status !== 'complete');
    this._save();
  }

  _save() {
    writeJson(path.join(featuresConfig.USER_DATA_DIR, 'downloads.json'), this.downloads);
  }
}

// --- Recent Searches ---

class SearchHistory {
  constructor() {
    this.searches = readJson(path.join(featuresConfig.USER_DATA_DIR, 'search-history.json'), []);
  }

  add(query, resultCount, source) {
    const index = this.searches.findIndex(s => s.query === query);
    if (index >= 0) {
      this.searches[index].count++;
      this.searches[index].lastUsed = Date.now();
      if (source) this.searches[index].sources.push(source);
    } else {
      this.searches.push({
        query,
        count: 1,
        firstUsed: Date.now(),
        lastUsed: Date.now(),
        resultCount,
        sources: source ? [source] : [],
      });
    }
    this.searches.sort((a, b) => b.lastUsed - a.lastUsed);
    this._save();
  }

  getSuggestions(query, limit = 10) {
    if (!query) return [];
    const q = query.toLowerCase();
    return this.searches
      .filter(s => s.query.toLowerCase().includes(q) && s.query !== query)
      .slice(0, limit)
      .map(s => s.query);
  }

  getAll(limit = 50) {
    return this.searches.slice(0, limit);
  }

  clear() {
    this.searches = [];
    this._save();
  }

  _save() {
    writeJson(path.join(featuresConfig.USER_DATA_DIR, 'search-history.json'), this.searches);
  }
}

// --- Session Restore ---

class SessionManager {
  constructor() {
    this.data = readJson(path.join(featuresConfig.USER_DATA_DIR, 'session.json'), {
      windows: [],
      tabs: [],
      settings: {},
      restoredAt: null,
    });
  }

  saveSession(tabs) {
    this.data.tabs = tabs.map(t => ({
      url: t.url,
      title: t.title,
      isPinned: t.isPinned,
      isActive: t.isActive,
    }));
    this.data.restoredAt = Date.now();
    this._save();
  }

  getSession() {
    return this.data;
  }

  clearSession() {
    this.data = { windows: [], tabs: [], settings: {}, restoredAt: null };
    this._save();
  }

  _save() {
    writeJson(path.join(featuresConfig.USER_DATA_DIR, 'session.json'), this.data);
  }
}

// --- Main Instances ---

const passwordManager = new PasswordManager();
const browserHistory = new BrowserHistory();
const bookmarks = new BrowserBookmarks();
const readingList = new ReadingList();
const downloads = new DownloadManager();
const searchHistory = new SearchHistory();
const sessionManager = new SessionManager();

module.exports = {
  PasswordManager,
  NoteManager,
  OtpManager,
  getKey,
  readVault,
  vaultExists,
  writeVault,
  removeVault,
  wrapDataKey,
  unwrapDataKey,
  setVaultKey,
  clearVaultKey,
  storeOsKey,
  removeOsKey,
  BrowserHistory,
  BrowserBookmarks,
  ReadingList,
  DownloadManager,
  SearchHistory,
  SessionManager,
  passwordManager,
  noteManager: new NoteManager(),
  otpManager: new OtpManager(),
  browserHistory,
  bookmarks,
  readingList,
  downloads,
  searchHistory,
  sessionManager,
  featuresConfig,
  encryptValue,
  decryptValue,
  readJson,
  writeJson,
};
