// Импорт из других браузеров (Brave/Chrome/Edge/Firefox): закладки и история.
// Общий модуль: require в main/тестах, window.MIX_IMPORT в оболочке.
// Данные чужих браузеров недоверенные: всё нормализуется, капается и дедупится.

const MAX_BOOKMARKS = 5000;
const MAX_HISTORY = 20000;

function cleanTitle(v) { return String(v == null ? '' : v).trim().slice(0, 200); }

function httpUrl(v) {
  const s = String(v || '');
  return /^https?:\/\//i.test(s) ? s : '';
}

// Chrome/Edge: Bookmarks JSON -> плоский список {url,title,folder}.
function chromiumBookmarks(json) {
  const out = [];
  const seen = new Set();
  const walk = (node, folder) => {
    if (!node || typeof node !== 'object' || out.length >= MAX_BOOKMARKS) return;
    if (node.type === 'url') {
      const url = httpUrl(node.url);
      if (!url || seen.has(url)) return;
      seen.add(url);
      out.push({ url, title: cleanTitle(node.name), folder: String(folder || '').slice(0, 200) });
      return;
    }
    const nextFolder = node.type === 'folder' && node.name ? (folder ? folder + '/' + node.name : String(node.name)) : folder;
    if (Array.isArray(node.children)) for (const c of node.children) walk(c, nextFolder);
  };
  const roots = json && typeof json === 'object' ? json.roots : null;
  if (roots && typeof roots === 'object') for (const key of ['bookmark_bar', 'other', 'synced']) if (roots[key]) walk(roots[key], '');
  return out;
}

// Chromium хранит время в микросекундах с 1601-01-01.
function chromiumTimeToMs(t) {
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(0, Math.round(n / 1000 - 11644473600000));
}

// Строки истории из sqlite (Chrome/Edge: lastVisit в chrome-времени;
// Firefox: lastVisit уже в микросекундах эпохи Unix).
function historyRows(rows, timeConv) {
  const conv = typeof timeConv === 'function' ? timeConv : (x) => Number(x) || 0;
  const out = [];
  const seen = new Set();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || out.length >= MAX_HISTORY) break;
    const url = httpUrl(r.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ url, title: cleanTitle(r.title), visits: Math.max(1, parseInt(r.visits, 10) || 1), lastVisit: conv(r.lastVisit) });
  }
  return out;
}

// Закладки Firefox (moz_bookmarks JOIN moz_places) -> тот же формат.
function firefoxBookmarks(rows) {
  const out = [];
  const seen = new Set();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || out.length >= MAX_BOOKMARKS) break;
    const url = httpUrl(r.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ url, title: cleanTitle(r.title), folder: String(r.folder || '').slice(0, 200) });
  }
  return out;
}

// Только то, чего ещё нет у нас (по URL).
function mergeBookmarks(existing, items) {
  const have = new Set();
  for (const x of Array.isArray(existing) ? existing : []) {
    const u = typeof x === 'string' ? x : (x && x.url);
    if (u) have.add(u);
  }
  const out = [];
  for (const it of Array.isArray(items) ? items : []) {
    if (!it || !it.url || have.has(it.url)) continue;
    have.add(it.url);
    out.push(it);
  }
  return out;
}

const importApi = { MAX_BOOKMARKS, MAX_HISTORY, chromiumBookmarks, chromiumTimeToMs, historyRows, firefoxBookmarks, mergeBookmarks };
if (typeof module !== 'undefined' && module.exports) module.exports = importApi;
if (typeof window !== 'undefined') window.MIX_IMPORT = importApi;
