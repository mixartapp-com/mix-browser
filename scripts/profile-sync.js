// Синхронизация профиля через общую папку.
// Экспортирует только безопасное подмножество настроек и пользовательские данные,
// импорт валидирует JSON и никогда не заменяет локальные данные удалением.

const crypto = require('node:crypto');
const { normalizeClearOnExit } = require('./clear-on-exit');
const { normalizeContainers } = require('./containers');

const asBool = (v) => v === true || v === 'true';
const asString = (max) => (v) => String(v == null ? '' : v).slice(0, max);

// Белый список настроек: никаких секретов, путей, расширений и привязки домена.
const SYNCABLE_CONFIG = {
  theme: (v) => (v === 'light' ? 'light' : 'dark'),
  lang: (v) => (v === 'en' ? 'en' : 'ru'),
  homepage: asString(500),
  searchServerUrl: asString(500),
  searchSuggest: asBool,
  searchSafeSearch: (v) => (['strict', 'moderate', 'off'].includes(v) ? v : 'moderate'),
  searchRegion: asString(12),
  translateEndpoint: asString(500),
  translateTarget: asString(8),
  adBlockEnabled: asBool,
  trackerBlockEnabled: asBool,
  stripTrackingParams: asBool,
  forceHttps: asBool,
  noCookies: asBool,
  dnt: asBool,
  anonymizeIP: asBool,
  privacyProfile: (v) => (['standard', 'strict', 'custom'].includes(v) ? v : 'standard'),
  referrerPolicy: (v) => (['default', 'strict-origin', 'none'].includes(v) ? v : 'default'),
  clearOnExit: asBool,
  clearOnExitCategories: (v) => normalizeClearOnExit(v),
  restoreSession: asBool,
  memorySaver: asBool,
  showBookmarksBar: asBool,
  verticalTabs: asBool,
  tabDensity: (v) => (['compact', 'comfortable', 'spacious'].includes(v) ? v : 'comfortable'),
  tabSound: asBool,
  containers: (v) => normalizeContainers(v),
  dnsOverHttps: (v) => (['none', 'cloudflare', 'google', 'firefox'].includes(v) ? v : 'none'),
};

function pickConfig(config) {
  const out = {};
  if (!config || typeof config !== 'object') return out;
  for (const key of Object.keys(SYNCABLE_CONFIG)) {
    if (config[key] === undefined) continue;
    try { out[key] = SYNCABLE_CONFIG[key](config[key]); } catch { /* skip */ }
  }
  return out;
}

function buildBundle({ profileId, profileName, config, bookmarks, history, searchHistory, readingList, namedSessions }) {
  return {
    type: 'mix-profile-sync',
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: {
      id: String(profileId || 'default').slice(0, 40),
      name: String(profileName || '').slice(0, 40),
    },
    config: pickConfig(config),
    bookmarks: Array.isArray(bookmarks) ? bookmarks.slice(0, 20000) : [],
    history: Array.isArray(history) ? history.slice(0, 50000) : [],
    searchHistory: Array.isArray(searchHistory) ? searchHistory.slice(0, 10000) : [],
    readingList: Array.isArray(readingList) ? readingList.slice(0, 5000) : [],
    namedSessions: Array.isArray(namedSessions) ? namedSessions.slice(0, 30) : [],
  };
}

// Слияние списка чтения и именованных сессий между устройствами без удалений.
function mergeReadingList(local, remote) {
  const seen = new Set((local || []).map((x) => String((x && x.url) || '')));
  const add = [];
  for (const r of remote || []) {
    const url = String((r && r.url) || '');
    if (!url || !/^https?:/i.test(url) || seen.has(url)) continue;
    seen.add(url);
    add.push({ url, title: String((r && r.title) || '') });
  }
  return add;
}

function mergeNamedSessions(local, remote) {
  const keyOf = (s) => String((s && s.name) || '').trim().toLowerCase();
  const localKeys = new Set((local || []).map(keyOf).filter(Boolean));
  const add = [];
  const added = new Set();
  for (const s of remote || []) {
    if (!s || !Array.isArray(s.tabs) || !s.tabs.length) continue;
    const k = keyOf(s);
    if (!k || localKeys.has(k) || added.has(k)) continue;
    added.add(k);
    add.push(s);
  }
  return add;
}

function parseBundle(text) {
  let data;
  try { data = JSON.parse(String(text || '')); } catch { return { ok: false, error: 'invalid-json' }; }
  if (!data || data.type !== 'mix-profile-sync' || Number(data.version) !== 1) {
    return { ok: false, error: 'invalid-format' };
  }
  const profile = data.profile && typeof data.profile === 'object' ? data.profile : {};
  return {
    ok: true,
    bundle: {
      exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt.slice(0, 40) : '',
      profile: { id: String(profile.id || '').slice(0, 40), name: String(profile.name || '').slice(0, 40) },
      config: pickConfig(data.config),
      bookmarks: Array.isArray(data.bookmarks) ? data.bookmarks.slice(0, 20000) : [],
      history: Array.isArray(data.history) ? data.history.slice(0, 50000) : [],
      searchHistory: Array.isArray(data.searchHistory) ? data.searchHistory.slice(0, 10000) : [],
      readingList: Array.isArray(data.readingList) ? data.readingList.slice(0, 5000) : [],
      namedSessions: Array.isArray(data.namedSessions) ? data.namedSessions.slice(0, 30) : [],
    },
  };
}

function flattenBookmarks(nodes, out) {
  const list = out || [];
  for (const n of nodes || []) {
    if (!n || typeof n !== 'object') continue;
    if (n.isFolder) flattenBookmarks(n.children, list);
    else if (typeof n.url === 'string' && /^https?:/i.test(n.url)) list.push({ url: n.url, title: String(n.title || '') });
  }
  return list;
}

// Возвращает только отсутствующие локально закладки.
function mergeBookmarks(localList, remoteList) {
  const seen = new Set((localList || []).map((x) => String(x.url || '')));
  const add = [];
  for (const r of remoteList || []) {
    const url = String((r && r.url) || '');
    if (!url || !/^https?:/i.test(url) || seen.has(url)) continue;
    seen.add(url);
    add.push({ url, title: String((r && r.title) || '') });
  }
  return add;
}

// Объединяет историю по URL: сохраняет максимум визитов и последнюю дату.
function mergeHistory(local, remote) {
  const map = new Map();
  for (const h of local || []) {
    if (!h || typeof h.url !== 'string') continue;
    map.set(h.url, { ...h });
  }
  for (const h of remote || []) {
    if (!h || typeof h.url !== 'string' || !/^https?:/i.test(h.url)) continue;
    const cur = map.get(h.url);
    if (!cur) {
      map.set(h.url, {
        url: h.url,
        title: String(h.title || ''),
        visitCount: Number(h.visitCount) || 1,
        firstVisit: Number(h.firstVisit) || 0,
        lastVisit: Number(h.lastVisit) || 0,
      });
    } else {
      cur.visitCount = Math.max(Number(cur.visitCount) || 1, Number(h.visitCount) || 1);
      cur.lastVisit = Math.max(Number(cur.lastVisit) || 0, Number(h.lastVisit) || 0);
      if (!cur.title && h.title) cur.title = String(h.title);
    }
  }
  return [...map.values()];
}

function mergeSearchHistory(localQueries, remoteEntries) {
  const seen = new Set((localQueries || []).map((q) => String(q)));
  const add = [];
  for (const e of remoteEntries || []) {
    const q = String((e && e.query) || e || '').trim();
    if (!q || seen.has(q)) continue;
    seen.add(q);
    add.push(q);
  }
  return add;
}

// План слияния локального и удалённого состояния для фоновой синхронизации.
// Политика разрешения конфликтов: объединение без удалений (union) —
// локальные записи никогда не теряются; совпавшие по URL записи считаются
// конфликтами и разрешаются в пользу объединённого значения (max visits,
// последняя дата). Настройки в фоне не перезаписываются.
function planMerge(local, remote) {
  const l = local || {};
  const r = remote || {};
  const localBookmarks = Array.isArray(l.bookmarks) ? l.bookmarks : [];
  const remoteBookmarks = flattenBookmarks(r.bookmarks);
  const bookmarksToAdd = mergeBookmarks(localBookmarks, remoteBookmarks);

  const localHistory = Array.isArray(l.history) ? l.history : [];
  const localHistoryUrls = new Set(localHistory.map((h) => h.url));
  const historyToAdd = mergeHistory(localHistory, r.history).filter((h) => !localHistoryUrls.has(h.url));

  const localQueries = Array.isArray(l.searchQueries) ? l.searchQueries : [];
  const searchToAdd = mergeSearchHistory(localQueries, r.searchHistory);

  const readingToAdd = mergeReadingList(l.readingList, r.readingList);
  const sessionsToAdd = mergeNamedSessions(l.namedSessions, r.namedSessions);

  const localBookmarkUrls = new Set(localBookmarks.map((b) => String(b.url || '')));
  return {
    bookmarksToAdd,
    historyToAdd,
    searchToAdd,
    readingToAdd,
    sessionsToAdd,
    conflicts: {
      bookmarks: remoteBookmarks.filter((b) => localBookmarkUrls.has(b.url)).length,
      history: Math.max(0, (Array.isArray(r.history) ? r.history.length : 0) - historyToAdd.length),
      searchHistory: Math.max(0, (Array.isArray(r.searchHistory) ? r.searchHistory.length : 0) - searchToAdd.length),
      readingList: Math.max(0, (Array.isArray(r.readingList) ? r.readingList.length : 0) - readingToAdd.length),
      namedSessions: Math.max(0, (Array.isArray(r.namedSessions) ? r.namedSessions.length : 0) - sessionsToAdd.length),
    },
  };
}

// Опциональное шифрование бандла парольной фразой (scrypt + AES-256-GCM).
function encryptBundle(text, passphrase) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(String(passphrase), salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(String(text), 'utf8'), cipher.final()]);
  return {
    type: 'mix-profile-sync-enc',
    version: 1,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: data.toString('base64'),
  };
}

function isEncryptedBundle(obj) {
  return !!(obj && obj.type === 'mix-profile-sync-enc' && Number(obj.version) === 1);
}

function decryptBundle(obj, passphrase) {
  if (!isEncryptedBundle(obj)) throw new Error('not-encrypted');
  const key = crypto.scryptSync(String(passphrase), Buffer.from(obj.salt, 'base64'), 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(obj.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(obj.tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(obj.data, 'base64')), decipher.final()]).toString('utf8');
}

module.exports = {
  encryptBundle,
  decryptBundle,
  isEncryptedBundle,
  SYNCABLE_CONFIG,
  pickConfig,
  buildBundle,
  parseBundle,
  flattenBookmarks,
  mergeBookmarks,
  mergeHistory,
  mergeSearchHistory,
  mergeReadingList,
  mergeNamedSessions,
  planMerge,
};
