const { app, BrowserWindow, ipcMain, session, shell, Menu, protocol, dialog, clipboard, webContents, net } = require('electron');
const nodeCrypto = require('node:crypto');
const path = require('node:path');
const https = require('node:https');
const tls = require('node:tls');
const fs = require('node:fs');
const zlib = require('node:zlib');
const { pathToFileURL } = require('node:url');
const { fork } = require('node:child_process');
const Store = require('electron-store');
const { setupAutoUpdater } = require('./scripts/auto-updater');
const { securityConfig } = require('./search-engine/security.config');
const {
  passwordManager, browserHistory, bookmarks, downloads,
  searchHistory, sessionManager, encryptValue, decryptValue,
} = require('./search-engine/browser-features');

// --- Production console isolation ---
// In production (packaged app), keep internal console output away from the
// IDE/crashpad console so stack traces, paths and internal state can't leak.
const IS_PRODUCTION = app.isPackaged === true;
if (IS_PRODUCTION) {
  const fs = require('node:fs');
  const path = require('node:path');
  const userData = app.getPath('userData');
  const logDir = path.join(userData, 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  const logFile = path.join(logDir, `mix-console-${process.pid}.log`);

  const logLine = (level, args) => {
    const msg = `[${new Date().toISOString()}] [${process.pid}] [${level}] ` +
      args
        .map((a) => {
          try { return JSON.stringify(a); } catch { return String(a); }
        })
        .filter(Boolean)
        .join(' ');
    try { fs.appendFileSync(logFile, msg + '\n'); } catch { /* ignore write errors */ }
  };

  console.log = (...args) => logLine('LOG', args);
  console.info = (...args) => logLine('INFO', args);
  console.warn = (...args) => logLine('WARN', args);
  console.error = (...args) => logLine('ERROR', args);
  console.debug = (...args) => logLine('DEBUG', args);
}

// Запуск поискового сервера
let searchServerProcess = null;
let torCheckTimer = null;

function waitForServer(retries, cb) {
  const http = require('node:http');
  const req = http.get('http://127.0.0.1:3456/', (res) => {
    cb(true);
  });
  req.on('error', () => {
    if (retries > 0) {
      setTimeout(() => waitForServer(retries - 1, cb), 500);
    } else {
      cb(false);
    }
  });
  req.end();
}

function startSearchServer() {
  if (searchServerProcess) return;

  // Копируем начальные данные в userData при первом запуске
  const fs = require('node:fs');
  const userData = app.getPath('userData');
  const dataDir = path.join(userData, 'search-data');
  const bundledDataDir = path.join(__dirname, 'search-engine', 'data');
  const versionFile = path.join(dataDir, '.version');
  const bundledVersion = '1.2.2';
  let needsUpdate = true;
  if (fs.existsSync(dataDir) && fs.existsSync(versionFile)) {
    try {
      const currentVersion = fs.readFileSync(versionFile, 'utf-8').trim();
      if (currentVersion === bundledVersion) needsUpdate = false;
    } catch {}
  }
  if (needsUpdate) {
    fs.mkdirSync(dataDir, { recursive: true });
    if (fs.existsSync(bundledDataDir)) {
      for (const file of fs.readdirSync(bundledDataDir)) {
        const src = path.join(bundledDataDir, file);
        const dst = path.join(dataDir, file);
        if (fs.statSync(src).isFile()) {
          fs.copyFileSync(src, dst);
        }
      }
    }
    fs.writeFileSync(versionFile, bundledVersion);
  }

  const serverPath = path.join(__dirname, 'search-engine', 'server.js');
  // Проверяем, доступен ли внешний поисковый сервер (Docker)
  const searchHost = process.env.MIX_SEARCH_HOST_EXTERNAL || '127.0.0.1';
  const searchPort = process.env.MIX_SEARCH_PORT_EXTERNAL || '3456';

  // Если внешний сервер доступен — не запускаем локальный
  const net = require('node:net');
  const socket = new net.Socket();
  let handled = false;
  socket.setTimeout(2000);
  socket.on('connect', () => {
    if (handled) return;
    handled = true;
    clearTimeout(socket._timeoutId);
    socket.destroy();
    console.log('[SEARCH] Обнаружен внешний поисковый сервер:', searchHost + ':' + searchPort);
    // Не запускаем локальный сервер
    waitForServer(20, (ok) => {
      createStartupWindow({});
      if (!app.isPackaged) {
        console.log('[UPDATE] Режим разработки — автообновление отключено');
      } else {
        const mainWindow = BrowserWindow.getAllWindows()[0];
        if (mainWindow) setupAutoUpdater(mainWindow);
      }
    });
  });
  socket.on('error', () => {
    if (handled) return;
    handled = true;
    console.log('[SEARCH] Внешний сервер недоступен, запускаем локальный');
    searchServerProcess = fork(serverPath, [], {
      env: {
        ...process.env,
        MIX_SEARCH_HOST: '127.0.0.1',
        MIX_SEARCH_PORT: '3456',
        MIX_HTTPS_PORT: '3457',
        MIX_ENABLE_HTTPS: 'false',
        MIX_DATA_DIR: path.join(app.getPath('userData'), 'search-data'),
      },
      silent: true,
    });
    if (searchServerProcess) {
      searchServerProcess.stdout.on('data', (d) => console.log('[SEARCH]', d.toString().trim()));
      searchServerProcess.stderr.on('data', (d) => console.error('[SEARCH ERR]', d.toString().trim()));
      searchServerProcess.on('exit', (code) => {
        console.log('[SEARCH] Сервер завершён с кодом', code);
        searchServerProcess = null;
      });
    }
    waitForServer(20, (ok) => {
      createStartupWindow({});
      if (!app.isPackaged) {
        console.log('[UPDATE] Режим разработки — автообновление отключено');
      } else {
        const mainWindow = BrowserWindow.getAllWindows()[0];
        if (mainWindow) setupAutoUpdater(mainWindow);
      }
    });
  });
  socket.on('timeout', () => {
    if (handled) return;
    handled = true;
    socket.destroy();
    console.log('[SEARCH] Таймаут подключения, запускаем локальный сервер');
    searchServerProcess = fork(serverPath, [], {
      env: {
        ...process.env,
        MIX_SEARCH_HOST: '127.0.0.1',
        MIX_SEARCH_PORT: '3456',
        MIX_HTTPS_PORT: '3457',
        MIX_ENABLE_HTTPS: 'false',
        MIX_DATA_DIR: path.join(app.getPath('userData'), 'search-data'),
      },
      silent: true,
    });
    if (searchServerProcess) {
      searchServerProcess.stdout.on('data', (d) => console.log('[SEARCH]', d.toString().trim()));
      searchServerProcess.stderr.on('data', (d) => console.error('[SEARCH ERR]', d.toString().trim()));
      searchServerProcess.on('exit', (code) => {
        console.log('[SEARCH] Сервер завершён с кодом', code);
        searchServerProcess = null;
      });
    }
    waitForServer(20, (ok) => {
      createStartupWindow({});
      if (!app.isPackaged) {
        console.log('[UPDATE] Режим разработки — автообновление отключено');
      } else {
        const mainWindow = BrowserWindow.getAllWindows()[0];
        if (mainWindow) setupAutoUpdater(mainWindow);
      }
    });
  });
  socket.connect(parseInt(searchPort), searchHost);
}

function stopSearchServer() {
  if (searchServerProcess) {
    try {
      searchServerProcess.kill();
    } catch (e2) {
      console.error('[MAIN] Ошибка остановки поискового сервера:', e2 && e2.message);
    }
    searchServerProcess = null;
  }
}

const store = new Store();

// ---------------------------------------------------------------------------
// Платформа
// ---------------------------------------------------------------------------
const IS_WINDOWS = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';
const IS_LINUX = process.platform === 'linux';

// ---------------------------------------------------------------------------
// Конфигурация по умолчанию
// ---------------------------------------------------------------------------
const CONFIG_DEFAULTS = {
  torEnabled: false,
  torProxy: IS_WINDOWS ? '127.0.0.1:9050' : '127.0.0.1:9050',
  adBlockEnabled: true,
  trackerBlockEnabled: true,
  forceHttps: true,
  // Публичный прод-деплой MIX Browser (MIX Search на https://suruuk.ru)
  homepage: 'https://suruuk.ru',
  searchServerUrl: 'https://suruuk.ru',
  searchEnabled: true,
  searchSafeSearch: 'moderate',
  searchRegion: 'ru',
  tabDensity: 'comfortable',
  tabSound: true,
  restoreSession: true,
  domain: { enabled: true, url: 'https://suruuk.ru' },
  zenMode: false,
  dnsOverHttps: 'none',
  extensions: [],
  windowState: { maximized: false, width: 1280, height: 850 },
};

// URL оболочки браузера (index.html) — открывается в главном окне
function getAppUrl() {
  return pathToFileURL(path.join(__dirname, 'index.html')).href;
}

// Встроенная стартовая страница (светлая, работает офлайн, без поискового сервера)
function getStartPageUrl() {
  const server = String(get('searchServerUrl') || 'https://suruuk.ru').trim().replace(/\/+$/, '');
  const url = pathToFileURL(path.join(__dirname, 'start.html'));
  url.searchParams.set('server', server);
  const domainCfg = get('domain');
  const domain = (domainCfg && domainCfg.enabled) ? String(domainCfg.url || '').trim().replace(/\/+$/, '') : '';
  if (domain) url.searchParams.set('domain', domain);
  return url.href;
}

// Домашняя страница: пользовательская, иначе встроенная start.html
function getHomepageUrl() {
  const custom = String(get('homepage') || '').trim();
  // Старый дефолт (поисковый сервер) больше не считается настройкой пользователя
  if (!custom || custom === 'http://127.0.0.1:3456/' || custom === 'http://127.0.0.1:3456') {
    return 'https://suruuk.ru'; // встроенная домашняя ссылка suruuk.ru, а не file:// start.html
  }
  return custom;
}

// URL оболочки: если доменная привязка включена — доменный URL, иначе file:// index.html
function getShellUrl() {
  // Среда (приоритет) + конфиг сохранённый в хранилище
  const envDomain = process.env.MIX_DOMAIN_URL;
  const domainCfg = get('domain');
  const candidates = [];
  if (envDomain) candidates.push(envDomain);
  // Доменную оболочку используем только если url задан И domain.enabled !== false
  if (domainCfg && domainCfg.url && domainCfg.enabled !== false) candidates.push(domainCfg.url);
  for (const raw of candidates) {
    if (!raw) continue;
    try {
      const u = new URL(String(raw).trim());
      if (u.protocol === 'https:' && u.hostname) return u.href;
    } catch {}
  }
  return getAppUrl();
}

function get(key, def) {
  return store.get(key, def !== undefined ? def : CONFIG_DEFAULTS[key]);
}
function set(key, value) {
  store.set(key, value);
}

// Сенситивные IPC (пароли/экспорт) разрешены только оболочке браузера,
// а не произвольной странице внутри webview.
function isTrustedShellSender(event) {
  try {
    const frameUrl = (event && event.senderFrame && event.senderFrame.url) || '';
    if (!frameUrl) return false;
    if (frameUrl.startsWith('file://')) return true;
    const shellUrl = getShellUrl();
    return !!shellUrl && (frameUrl === shellUrl || frameUrl.startsWith(shellUrl));
  } catch {
    return false;
  }
}

// --- Модель разрешений per-site (вместо blanket-deny) ---
// Безопасный default: всё запрещено; fullscreen разрешён всегда; права выдаются per origin+permission.
function normalizeOrigin(origin) {
  try { return new URL(origin).origin; } catch { return ''; }
}
function isPermissionGranted(origin, permission) {
  if (permission === 'fullscreen') return true; // fullscreen не опасен для приватности
  const o = normalizeOrigin(origin);
  if (!o) return false;
  const sp = get('sitePermissions', {}) || {};
  return !!(sp[o] && sp[o][permission] === true);
}
function setSitePermission(origin, permission, granted) {
  const o = normalizeOrigin(origin);
  if (!o || !permission) return false;
  const sp = { ...(get('sitePermissions', {}) || {}) };
  sp[o] = { ...(sp[o] || {}), [permission]: !!granted };
  set('sitePermissions', sp);
  return true;
}

// Корректный URL для вкладки браузера (http/https/about/file) — отсекает мёртвые домены
function isBrowserUrl(url) {
  if (typeof url !== 'string') return false;
  const u = String(url).trim();
  if (!u) return false;
  try {
    const parsed = new URL(u);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'about:' || parsed.protocol === 'file:';
  } catch {
    return false;
  }
}

// --- DNS-over-HTTPS (Secure DNS) ---
// Темплеты DoH URI (поддерживаются Chromium/Chrome — проверено через Local State + chrome://net-internals)
const DOH_TEMPLATES = {
  cloudflare: 'https://cloudflare-dns.com/dns-query',
  google: 'https://dns.google/dns-query{?dns}',
  firefox: 'https://mozilla.cloudflare-dns.com/dns-query',
};

function applyDnsOverHttps() {
  try {
    const provider = get('dnsOverHttps') || 'none';
    const templates = DOH_TEMPLATES[provider];
    const localStatePath = path.join(app.getPath('userData'), 'Local State');
    let localState = {};
    try { localState = JSON.parse(fs.readFileSync(localStatePath, 'utf-8')); } catch {}
    if (typeof localState !== 'object' || localState === null) localState = {};
    localState.dns_over_https = {
      mode: templates ? 'automatic' : 'off',
      templates: templates || '',
    };
    fs.mkdirSync(path.dirname(localStatePath), { recursive: true });
    fs.writeFileSync(localStatePath, JSON.stringify(localState, null, 2));
    console.log('[MAIN] DoH:', provider || 'off');
  } catch (e2) {
    console.error('[MAIN] Ошибка настройки DoH:', e2 && e2.message);
  }
}
applyDnsOverHttps();

// --- WebRTC Leak Protection (стандартный блок) ---
// --webrtc-ip-handling-policy=default_public_interface_only — WebRTC использует только публичный интерфейс,
// локальные IP не попадают в ICE-кандидаты (маскировка локального IP)
app.commandLine.appendSwitch('webrtc-ip-handling-policy', 'default_public_interface_only');
console.log('[MAIN] WebRTC IP handling: default_public_interface_only');

// --- Расширения (Chrome Web Store + загрузка распакованных папок) ---
function parseCrxHeader(buf) {
  if (buf.length < 12 || buf.slice(0, 4).toString('latin1') !== 'Cr24') return null;
  const version = buf.readUInt32LE(4);
  const headerLength = buf.readUInt32LE(8);
  if ((version !== 2 && version !== 3) || 8 + headerLength > buf.length) return null;
  return { version, headerLength };
}

function extensionsList() {
  return (get('extensions') || []).map((e) => ({ id: e.id, name: e.name, path: e.path, active: !!e.active }));
}

function extensionsWindow(e) {
  const win = BrowserWindow.fromWebContents(e.sender);
  return win && !win.isDestroyed() ? win : undefined;
}

function extensionsSession(e) {
  const win = extensionsWindow(e);
  return (win && win.webContents && win.webContents.session) || session.defaultSession;
}

async function extractCrx(crxBuf, destDir) {
  const header = parseCrxHeader(crxBuf);
  if (!header) throw new Error('invalid-crx');
  fs.mkdirSync(destDir, { recursive: true });
  const tmpZip = path.join(destDir + '.zip');
  fs.writeFileSync(tmpZip, crxBuf.slice(8 + header.headerLength));
  const extract = require('extract-zip');
  // extract-zip v2: Promise API, без callback.
  await extract(tmpZip, { dir: destDir });
  fs.rmSync(tmpZip, { force: true });
}

function fetchCrx(url, depth = 0) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        if (depth > 5) { reject(new Error('too-many-redirects')); return; }
        fetchCrx(new URL(res.headers.location, url).href, depth + 1).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) { reject(new Error('http-' + res.statusCode)); return; }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    });
    req.on('error', reject);
  });
}

async function loadExtensionsForSession(ses) {
  try {
    const exts = get('extensions') || [];
    for (const ext of exts) {
      if (!ext.path || !fs.existsSync(ext.path)) continue;
      try {
        const loaded = await ses.loadExtension(ext.path);
        ext.id = loaded.id || ext.id;
        ext.name = loaded.name || ext.name;
        ext.active = true;
      } catch (e2) {
        console.error('[MAIN] Ошибка загрузки расширения:', ext.path, e2 && e2.message);
      }
    }
    set('extensions', exts);
  } catch {}
}

// Список загруженных расширений
ipcMain.handle('browser:extensions-list', () => extensionsList());

// Добавить расширение (по пути или диалог выбора папки)
ipcMain.handle('browser:extensions-add', async (e, { path: extPath }) => {
  try {
    let target = extPath;
    if (!target) {
      const picked = await dialog.showOpenDialog(extensionsWindow(e), {
        properties: ['openDirectory'],
        title: 'Выберите папку с расширением (Chrome Web Store → Unpacked)',
      });
      if (picked.canceled || picked.filePaths.length === 0) return { ok: false, canceled: true };
      target = picked.filePaths[0];
    }
    if (!target || !fs.existsSync(target)) return { ok: false, error: 'not-found' };
    const ses = extensionsSession(e);
    const loaded = await ses.loadExtension(target);
    const exts = get('extensions') || [];
    const existing = exts.find((x) => x.path === target || x.id === loaded.id);
    if (!existing) {
      exts.push({ id: loaded.id, name: loaded.name || path.basename(target), path: target, active: true });
      set('extensions', exts);
    }
    return { ok: true, added: loaded.name || path.basename(target), extensions: extensionsList() };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'load-error' };
  }
});

// Удалить расширение
ipcMain.handle('browser:extensions-remove', async (e, { id, path: extPath }) => {
  try {
    const exts = (get('extensions') || []).filter((x) => !(x.path === extPath || x.id === id));
    set('extensions', exts);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'remove-error' };
  }
});

// Скачать из Chrome Web Store по ID (CRX → распаковка → загрузка)
ipcMain.handle('browser:extensions-download-cws', async (e, { extensionId }) => {
  try {
    if (!extensionId || !/^[a-p]{32}$/.test(extensionId)) return { ok: false, error: 'invalid-id' };
    const url = `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=120&x=id-${extensionId}-update&ucrt=installed`;
    const crxBuf = await fetchCrx(url);
    const destDir = path.join(app.getPath('userData'), 'extensions', extensionId);
    fs.rmSync(destDir, { recursive: true, force: true });
    await extractCrx(crxBuf, destDir);
    const ses = extensionsSession(e);
    const loaded = await ses.loadExtension(destDir);
    const exts = get('extensions') || [];
    const existing = exts.find((x) => x.id === loaded.id || x.path === destDir);
    if (!existing) {
      exts.push({ id: loaded.id, name: loaded.name || extensionId, path: destDir, active: true });
      set('extensions', exts);
    }
    return { ok: true, added: loaded.name || extensionId, extensions: extensionsList() };
  } catch (err) {
    console.error('[MAIN] Ошибка скачивания расширения из Chrome Web Store:', err && err.message);
    return { ok: false, error: err && err.message ? err.message : 'download-error' };
  }
});

// Сохранить страницу как PDF (base64 → userData/prints/)
ipcMain.handle('browser:save-pdf', (e, { data, filename }) => {
  try {
    if (typeof data !== 'string' || !data) return { ok: false, error: 'no-data' };
    const dir = path.join(app.getPath('userData'), 'prints');
    fs.mkdirSync(dir, { recursive: true });
    const name = String(filename || '').replace(/[\\/:*?"<>|]/g, '_').slice(0, 100).trim() || 'page.pdf';
    const filePath = path.join(dir, name);
    fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
    return { ok: true, path: filePath, fileName: name };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'save-pdf-error' };
  }
});

// Информация о сертификате HTTPS-соединения (Node tls — read-only подключение к тому же хосту)
function ieCertField(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'object') {
    const parts = [];
    for (const k of ['C', 'ST', 'L', 'O', 'OU', 'CN', 'commonName', 'countryName', 'stateOrProvinceName', 'localityName', 'organizationName', 'organizationalUnitName']) {
      if (v[k]) parts.push(v[k]);
    }
    if (parts.length) return parts.join(' / ');
    try { return JSON.stringify(v).slice(0, 200); } catch { return String(v); }
  }
  return String(v);
}

// Сжатие данных пользователя: скриншоты (PNG) и PDF-файлы в userData → gzip (.gz)
ipcMain.handle('browser:compress-data', () => {
  try {
    const dirs = [path.join(app.getPath('userData'), 'screenshots'), path.join(app.getPath('userData'), 'prints')];
    let compressed = 0, bytesBefore = 0, bytesAfter = 0;
    for (const dir of dirs) {
      if (!fs.existsSync(dir)) continue;
      for (const f of fs.readdirSync(dir)) {
        if (f.endsWith('.gz')) continue;
        const file = path.join(dir, f);
        try {
          const buf = fs.readFileSync(file);
          const gz = zlib.gzipSync(buf);
          fs.writeFileSync(file + '.gz', gz);
          fs.unlinkSync(file);
          compressed++;
          bytesBefore += buf.length;
          bytesAfter += gz.length;
        } catch {}
      }
    }
    return { ok: true, compressed, bytesBefore, bytesAfter, bytesSaved: Math.max(0, bytesBefore - bytesAfter) };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'compress-error' };
  }
});

// Новости: парсинг RSS-фида (Google News RSS по умолчанию, оверрайд через MIX_NEWS_RSS)
const NEWS_FEED_URL = process.env.MIX_NEWS_RSS || 'https://feeds.bbci.co.uk/news/rss.xml';
let newsFeedCache = { at: 0, items: [] };
const NEWS_CACHE_TTL = 5 * 60 * 1000;
function parseRssItems(xml) {
  const items = [];
  const re = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = re.exec(xml))) {
    const blk = m[1];
    const title = (blk.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
    const link = (blk.match(/<link[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || '';
    const t = String(title || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').trim();
    if (t) items.push({ title: t, link: String(link || '').trim().replace(/&amp;/g, '&') });
  }
  return items;
}
function fetchText(url, maxRedirects = 3) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && maxRedirects > 0) {
        resolve(fetchText(new URL(res.headers.location, url).href, maxRedirects - 1));
        return;
      }
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => resolve(d));
    }).on('error', reject);
  });
}
ipcMain.handle('browser:news-feed', async () => {
  try {
    if (Date.now() - newsFeedCache.at < NEWS_CACHE_TTL) return { ok: true, items: newsFeedCache.items, cached: true };
    const xml = await fetchText(NEWS_FEED_URL);
    const items = parseRssItems(xml).slice(0, 20);
    newsFeedCache = { at: Date.now(), items };
    return { ok: true, items, cached: false };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'news-error', items: [] };
  }
});

ipcMain.handle('browser:certificate-info', async (e, { url }) => {
  try {
    const u = new URL(String(url || ''));
    if (u.protocol !== 'https:') return { ok: false, error: 'not-https' };
    const host = u.hostname;
    const port = Number(u.port || 443);
    return await new Promise((resolve) => {
      let settled = false;
      const socket = tls.connect({ host, port, servername: host, rejectUnauthorized: false }, () => {
        try {
          const cert = socket.getPeerCertificate(true) || {};
          settle({
            ok: true,
            host, port,
            subject: ieCertField(cert.subject) || cert.subjectName || '',
            issuer: ieCertField(cert.issuer) || cert.issuerName || '',
            serialNumber: cert.serialNumber || '',
            notBefore: cert.notBefore || cert.validFrom || cert.not_before || cert.valid_from || '',
            notAfter: cert.notAfter || cert.validTo || cert.not_after || cert.valid_to || '',
            subjectAltName: cert.subjectAltName || '',
            fingerprint: cert.fingerprint || '',
          });
        } catch { settle({ ok: false, error: 'tls-error' }); }
      });
      const settle = (res) => {
        if (settled) return;
        settled = true;
        try { socket.destroy(); } catch {}
        resolve(res);
      };
      socket.setTimeout(6000, () => { try { socket.destroy(); } catch {} settle({ ok: false, error: 'timeout' }); });
      socket.on('error', () => settle({ ok: false, error: 'tls-error' }));
    });
  } catch {
    return { ok: false, error: 'invalid-url' };
  }
});

// ---------------------------------------------------------------------------
// Список доменов для блокировки рекламы и трекеров (Brave-стиль)
// ---------------------------------------------------------------------------
const AD_BLOCK_LIST = [
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'amazon-adsystem.com',
  'taboola.com',
  'outbrain.com',
  'adnxs.com',
  'rubiconproject.com',
  'pubmatic.com',
  'openx.net',
  'yieldlab.net',
  'yandex.ru/adfox',
  'mc.yandex.ru',
];

const TRACKER_BLOCK_LIST = [
  'google-analytics.com',
  'googletagmanager.com',
  'facebook.com/tr',
  'connect.facebook.net',
  'analytics.twitter.com',
  'ads.linkedin.com',
  'bat.bing.com',
  'mc.yandex.ru',
  'vk.com/rtrg',
];

// ---------------------------------------------------------------------------
// Окна браузера
// ---------------------------------------------------------------------------
const windows = new Map(); // webContentsId -> { win, ses, tor }

// Создаёт новую вкладку в существующем окне браузера
function createTabFromLink(win, url) {
  if (!win || win.isDestroyed()) return false;

  // Если есть активное окно — добавляем вкладку
  const ses = win.webContents.session;
  configureSession(ses);

  // Добавляем вкладку в Map окон
  const wcId = win.webContents.id;
  const info = windows.get(wcId);
  if (!info) {
    // Создаём новое окно как фоллбэк
    createWindow({ url });
    return true;
  }

  // Сообщаем рендереру через postMessage о новой вкладке
  win.webContents.send('open-new-tab', url);
  return true;
}

function createWindow(options = {}) {
  const { url, tor = false, incognito = false } = options;

  // Инкогнито — эфемерная сессия: без диска, без cookies, без истории.
  // Обычные окна и вкладки используют одну общую сессию (как в настоящем браузере).
  const partition = incognito
    ? 'mix-incognito-' + Date.now() + Math.random()
    : 'persist:mix-main';
  const ses = session.fromPartition(partition, {
    cache: incognito ? false : true,
  });

  configureSession(ses);

  const { width, height, maximized } = get('windowState');

  const win = new BrowserWindow({
    width,
    height,
    x: options.x || undefined,
    y: options.y || undefined,
    maximized: maximized || options.maximized || false,
    show: false,
    icon: path.join(__dirname, IS_WINDOWS ? 'assets/icon.ico' : 'assets/icon.png'),
    titleBarStyle: IS_WINDOWS || IS_LINUX ? 'default' : 'hidden',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
      devTools: !app.isPackaged,
      webviewTag: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  // ID webContents окна — захватываем сразу: win.webContents будет уже недоступна (destroyed) в обработчиках close/closed
  const wcId = win.webContents.id;

  // Оболочка браузера — вкладки открываются внутри неё (file:// локально или домен)
  const shellUrl = getShellUrl();
  const localAppUrl = getAppUrl();
  if (shellUrl !== localAppUrl) {
    // Если доменная оболочка недоступна (ошибка TLS, 403, ничего не отдаётся) — откат к локальному shell,
    // чтобы приложение не оставалось чёрным экраном
    win.webContents.once('did-fail-load', (event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (isMainFrame && validatedURL === shellUrl) {
        console.warn('[MAIN] Удалённая оболочка не загрузилась, откат к локальному shell:', errorDescription);
        // Сбрасываем привязку домена раз и навсегда, чтобы больше не пыталась грузить сломанный домен
        try { set('domain', { enabled: false, url: '' }); } catch { /* ignore */ }
        win.loadURL(localAppUrl).catch(() => {});
      }
    });
    // Если домен отдаёт 200, но это не настоящая оболочка MIX Browser — тоже откатываемся и сбрасываем привязку
    let remoteShellFailed = false;
    win.webContents.on('did-finish-load', async () => {
      if (remoteShellFailed || win.webContents.getURL() !== shellUrl) return;
      try {
        const ok = await win.webContents.executeJavaScript(
          `!!document.querySelector('.shell') && (document.title || '').toUpperCase().includes('MIX BROWSER')`
        );
        if (!ok && !remoteShellFailed) {
          remoteShellFailed = true;
          console.warn('[MAIN] Удалённая оболочка не содержит MIX Browser shell, откат к локальному shell');
          try { set('domain', { enabled: false, url: '' }); } catch { /* ignore */ }
          win.loadURL(localAppUrl).catch(() => {});
        }
      } catch { /* ignore */ }
    });
  }
  win.loadURL(shellUrl).catch((err) => {
    if (shellUrl !== localAppUrl) {
      console.warn('[MAIN] loadURL удалённой оболочки не удался, откат:', err && err.message);
      try { set('domain', { enabled: false, url: '' }); } catch { /* ignore */ }
      win.loadURL(localAppUrl).catch(() => {});
    }
  });
  if (url) {
    // Если передан URL (например, из window.open в новом окне) — шлём в оболочку
    win.webContents.once('did-finish-load', () => {
      try { win.webContents.send('open-new-tab', url); } catch {}
    });
  }

  win.webContents.once('did-finish-load', () => {
    win.show();
    win.focus();
  });

  win.webContents.on('did-navigate', (page, urlNav) => {
    const info = windows.get(win.webContents.id);
    if (info) info.lastUrl = urlNav;
    win.webContents.send('url-changed', urlNav);

    // Трекинг истории (в режиме инкогнито — не сохраняем)
    if (!info?.incognito) {
      trackVisit(urlNav, win.webContents.getTitle());
      browserHistory.addVisit(urlNav, win.webContents.getTitle(), 0);
    }
  });

  win.webContents.on('page-title-updated', (e, title) => {
    e.preventDefault();
    const info = windows.get(win.webContents.id);
    const suffix = info?.incognito ? ' — Инкогнито' : '';
    win.setTitle(title ? `${title} — MIX Browser${suffix}` : `MIX Browser${suffix}`);
  });

  // Открываем новые ссылки в новых вкладках MIX Browser (не в системном браузере)
  win.webContents.setWindowOpenHandler(({ url, frameName, disposition }) => {
    // Все HTTP(S) ссылки открываем в MIX Browser
    if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
      const currentUrl = win.webContents.getURL();
      // Считаем ссылку результатом поиска: на домене поиска ИЛИ та же ссылка, что и у текущей
      const searchServer = get('searchServerUrl') || 'https://suruuk.ru';
      const isSearchResult = url === currentUrl || url.startsWith(searchServer);
      if (isSearchResult) {
        // Навигируем текущую вкладку
        win.webContents.loadURL(url);
      } else {
        // Создаём новую вкладку
        createTabFromLink(win, url);
      }
    }
    return { action: 'deny' };
  });

  win.on('closed', () => {
    try { windows.delete(wcId); } catch (e2) { console.error('[MAIN] Ошибка closed:', e2 && e2.message); }
  });

  // Обработка закрытия окна
  win.on('close', (e) => {
    try {
      const info = windows.get(wcId);
      if (!info) return;
      // Сохраняем состояние окна при закрытии
      const bounds = win.getBounds();
      set('windowState', {
        width: bounds.width,
        height: bounds.height,
        maximized: win.isMaximized(),
      });
    } catch (e2) {
      console.error('[MAIN] Ошибка при сохранении состояния окна:', e2 && e2.message);
    }
  });

  // Очистка при уничтожении webContents
  win.webContents.on('destroyed', () => {
    try { windows.delete(wcId); } catch (e2) { console.error('[MAIN] Ошибка destroyed:', e2 && e2.message); }
  });

  win.webContents.on('render-process-gone', (e, details) => {
    console.log('[WARN] Render process died:', details.reason);
    // Пытаемся восстановить окно при аварийном завершении рендерера, а не clean-exit.
    if ((details.reason === 'crashed' || details.reason === 'killed') && !win.isDestroyed()) {
      try {
        win.loadURL(getHomepageUrl());
      } catch {}
    }
  });

  win.webContents.on('unresponsive', () => {
    console.log('[WARN] WebContents unresponsive');
  });

  win.webContents.on('responsive', () => {
    console.log('[OK] WebContents responsive again');
  });

  windows.set(wcId, { win, ses, tor: !!tor, lastUrl: url, incognito: !!incognito });
  loadExtensionsForSession(ses).catch(() => {});

  return win;
}

// Создаёт окно при старте приложения: если окно уже есть — фокусируем его
function createStartupWindow(options = {}) {
  const existing = BrowserWindow.getAllWindows()[0];
  if (existing && !existing.isDestroyed()) {
    existing.show();
    existing.focus();
    return existing;
  }
  return createWindow(options);
}

function setupWebRequestFilter(ses) {
  const blockList = [
    ...(get('adBlockEnabled') ? AD_BLOCK_LIST : []),
    ...(get('trackerBlockEnabled') ? TRACKER_BLOCK_LIST : []),
  ];
  if (!blockList.length) return;

  ses.webRequest.onBeforeRequest(
    {
      urls: blockList.map((d) => `*://*.${d}/*`),
    },
    (details, callback) => {
      callback({ cancel: true });
    }
  );
}

// --- Единая настройка сессии: блокировки, Tor, приватность, загрузки ---
const configuredSessions = new WeakSet();
const knownSessions = new Set();

function applyProxy(ses) {
  if (!ses) return;
  try {
    if (get('torEnabled')) {
      ses.setProxy({ proxyRules: `socks5://${get('torProxy')}`, proxyBypassRules: '<local>' }).catch(() => {});
    } else {
      ses.setProxy({ mode: 'direct' }).catch(() => {});
    }
  } catch { /* ignore */ }
}

function installPrivacyHeaders(ses) {
  try {
    ses.webRequest.onBeforeSendHeaders((details, callback) => {
      const headers = { ...(details.requestHeaders || {}) };
      if (get('dnt')) {
        headers['DNT'] = '1';
        headers['Sec-GPC'] = '1';
      }
      if (get('noCookies')) {
        for (const key of Object.keys(headers)) {
          if (key.toLowerCase() === 'cookie') delete headers[key];
        }
      }
      callback({ requestHeaders: headers });
    });
    ses.webRequest.onHeadersReceived((details, callback) => {
      const headers = { ...(details.responseHeaders || {}) };
      if (get('noCookies')) {
        for (const key of Object.keys(headers)) {
          if (key.toLowerCase() === 'set-cookie') delete headers[key];
        }
      }
      callback({ responseHeaders: headers });
    });
  } catch { /* ignore */ }
}

function broadcastToShells(channel, payload) {
  for (const win of BrowserWindow.getAllWindows()) {
    try {
      if (!win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
        win.webContents.send(channel, payload);
      }
    } catch { /* ignore */ }
  }
}

function attachDownloadHandler(ses) {
  try {
    ses.on('will-download', (event, item) => {
      let entry;
      try {
        entry = downloads.addDownload(item.getURL(), item.getFilename(), item.getTotalBytes());
        downloads.updateProgress(entry.id, 0, 'downloading');
      } catch { return; }
      activeDownloadItems.set(entry.id, item);
      const total = item.getTotalBytes();
      item.on('updated', (e, state) => {
        if (state !== 'progressing') return;
        const received = item.getReceivedBytes();
        const percent = total > 0 ? Math.round((received / total) * 100) : 0;
        downloads.updateProgress(entry.id, percent, 'downloading');
        try { downloads.setPaused(entry.id, item.isPaused()); } catch { /* ignore */ }
        broadcastToShells('downloads:updated', downloads.getActiveDownloads());
      });
      item.once('done', (e, state) => {
        activeDownloadItems.delete(entry.id);
        const ok = state === 'completed';
        const status = ok ? 'complete' : (state === 'cancelled' ? 'cancelled' : 'error');
        downloads.updateProgress(entry.id, ok ? 100 : 0, status);
        try { downloads.setSavePath(entry.id, item.getSavePath()); } catch { /* ignore */ }
        broadcastToShells('downloads:updated', {
          active: downloads.getActiveDownloads(),
          completed: downloads.getCompletedDownloads(),
          done: { id: entry.id, filename: item.getFilename(), state },
        });
      });
    });
  } catch { /* ignore */ }
}

// Активные DownloadItem для управления пауза/возобновление/отмена.
const activeDownloadItems = new Map();

function configureSession(ses) {
  if (!ses) return;
  if (!configuredSessions.has(ses)) {
    configuredSessions.add(ses);
    knownSessions.add(ses);
    setupWebRequestFilter(ses);
    installPrivacyHeaders(ses);
    attachDownloadHandler(ses);
  }
  applyProxy(ses);
}

// Переприменить настройки ко всем известным сессиям (например, после смены Tor/приватности).
function reapplySessionSettings() {
  for (const ses of knownSessions) {
    try { configureSession(ses); } catch { /* ignore */ }
  }
}

// ---------------------------------------------------------------------------
// Жизненный цикл приложения
// ---------------------------------------------------------------------------
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  // --- Ошибки, которые иначе уронили бы приложение при закрытии ---
  process.on('uncaughtException', (err) => {
    console.error('[MAIN] uncaughtException:', err && err.stack ? err.stack : String(err));
  });
  process.on('unhandledRejection', (reason) => {
    console.error('[MAIN] unhandledRejection:', reason && reason.stack ? reason.stack : String(reason));
  });

  app.on('second-instance', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createStartupWindow({});
    } else {
      const win = BrowserWindow.getAllWindows()[0];
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    // Расширения — загрузка из userData (defaultSession)
    loadExtensionsForSession(session.defaultSession).catch(() => {});
    // Ad/tracker blocking, Tor, приватность и загрузки — на всех сессиях.
    try { configureSession(session.defaultSession); } catch (e2) {}
    // Защита webview / webContents (гостевые страницы).
    try {
      app.on('web-contents-created', (event, contents) => {
        try { configureSession(contents.session); } catch (e2) {}
        try {
          contents.setWindowOpenHandler(({ url }) => {
            if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
              createTabFromLink(BrowserWindow.fromWebContents(contents) || BrowserWindow.getAllWindows()[0], url);
            }
            return { action: 'deny' };
          });
        } catch (e2) {}
        try {
          // Модель разрешений per-site: default deny; fullscreen всегда; права per origin+permission.
          contents.session.setPermissionRequestHandler((wc, permission, callback, details) => {
            let origin = '';
            try {
              origin = (details && details.requestingOrigin) || '';
              if (!origin && wc && typeof wc.getURL === 'function') origin = new URL(wc.getURL()).origin;
            } catch { /* ignore */ }
            try { callback(isPermissionGranted(origin, permission)); } catch { callback(false); }
          });
          contents.session.setPermissionCheckHandler((wc, permission, requestingOrigin) => isPermissionGranted(requestingOrigin, permission));
        } catch (e2) {}
        // Webview: запрещаем опасные атрибуты.
        contents.on('will-attach-webview', (e, webPreferences, params) => {
          try { delete webPreferences.preload; } catch (e2) {}
          webPreferences.nodeIntegration = false;
          webPreferences.contextIsolation = true;
          webPreferences.sandbox = true;
          webPreferences.webSecurity = true;
          webPreferences.allowRunningInsecureContent = false;
          webPreferences.javascript = true;
          if (params) { delete params.preload; params.allowpopups = 'false'; }
        });
      });
    } catch (e2) {}
    if (IS_WINDOWS) {
      app.setAppUserModelId('com.mix.browser');
    }

    // Запускаем поисковый сервер
    startSearchServer();

    // Ожидаем готовности сервера
    waitForServer(20, (ok) => {
      createStartupWindow({});

      // Настройка автообновления (только в проде, не в dev)
      if (!app.isPackaged) {
        console.log('[UPDATE] Режим разработки — автообновление отключено');
      } else {
        const mainWindow = BrowserWindow.getAllWindows()[0];
        if (mainWindow) {
          setupAutoUpdater(mainWindow);
        }
      }
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createStartupWindow({});
      }
    });
  });

  app.on('window-all-closed', () => {
    try { stopSearchServer(); } catch (e2) { console.error('[MAIN] Ошибка window-all-closed:', e2 && e2.message); }
    if (!IS_MAC) {
      try { app.quit(); } catch (e2) { console.error('[MAIN] Ошибка app.quit:', e2 && e2.message); }
    }
  });

  // Graceful shutdown
  app.on('will-quit', () => {
    try { stopSearchServer(); } catch (e2) { console.error('[MAIN] Ошибка will-quit:', e2 && e2.message); }
    // Очистка таймеров и соединений
    if (torCheckTimer) { try { clearTimeout(torCheckTimer); } catch {} }
  });

  // Дополнительная обработка закрытия всех окон для Windows/Linux
  app.on('before-quit', () => {
    try {
      for (const info of windows.values()) {
        if (info.win && !info.win.isDestroyed()) {
          info.win.close();
        }
      }
    } catch (e2) { console.error('[MAIN] Ошибка before-quit:', e2 && e2.message); }
  });
}

// ---------------------------------------------------------------------------
// IPC: настройки браузера
// ---------------------------------------------------------------------------
ipcMain.handle('browser:get-config', () => ({
  firstRun: get('firstRun'),
  torEnabled: get('torEnabled'),
  torProxy: get('torProxy'),
  adBlockEnabled: get('adBlockEnabled'),
  trackerBlockEnabled: get('trackerBlockEnabled'),
  forceHttps: get('forceHttps'),
  homepage: getHomepageUrl(),
  startPageUrl: getStartPageUrl(),
  searchEnabled: get('searchEnabled'),
  searchSafeSearch: get('searchSafeSearch'),
  searchRegion: get('searchRegion'),
  searchServerUrl: get('searchServerUrl'),
  tabDensity: get('tabDensity'),
  tabSound: get('tabSound'),
  zenMode: get('zenMode'),
  dnsOverHttps: get('dnsOverHttps'),
  restoreSession: get('restoreSession'),
  noCookies: get('noCookies'),
  dnt: get('dnt'),
  anonymizeIP: get('anonymizeIP'),
  domain: get('domain'),
  extensions: get('extensions'),
  platform: process.platform,
}));

ipcMain.handle('browser:set-config', (e, config) => {
  if (config.torEnabled !== undefined) set('torEnabled', !!config.torEnabled);
  if (config.torProxy !== undefined) set('torProxy', config.torProxy);
  if (config.adBlockEnabled !== undefined) set('adBlockEnabled', !!config.adBlockEnabled);
  if (config.trackerBlockEnabled !== undefined) set('trackerBlockEnabled', !!config.trackerBlockEnabled);
  if (config.forceHttps !== undefined) set('forceHttps', !!config.forceHttps);
  if (config.homepage !== undefined) set('homepage', config.homepage);
  if (config.searchEnabled !== undefined) set('searchEnabled', !!config.searchEnabled);
  if (config.searchSafeSearch !== undefined) set('searchSafeSearch', config.searchSafeSearch);
  if (config.searchRegion !== undefined) set('searchRegion', config.searchRegion);
  if (config.searchServerUrl !== undefined) set('searchServerUrl', config.searchServerUrl);
  if (config.tabDensity !== undefined) set('tabDensity', config.tabDensity);
  if (config.tabSound !== undefined) set('tabSound', config.tabSound);
  if (config.zenMode !== undefined) set('zenMode', !!config.zenMode);
  if (config.dnsOverHttps !== undefined) { set('dnsOverHttps', config.dnsOverHttps); applyDnsOverHttps(); }
  if (config.firstRun !== undefined) set('firstRun', !!config.firstRun);
  if (config.restoreSession !== undefined) set('restoreSession', !!config.restoreSession);
  if (config.tabSound !== undefined) set('tabSound', !!config.tabSound);
  if (config.noCookies !== undefined) set('noCookies', !!config.noCookies);
  if (config.dnt !== undefined) set('dnt', !!config.dnt);
  if (config.anonymizeIP !== undefined) set('anonymizeIP', !!config.anonymizeIP);
  if (config.domain !== undefined) {
    const d = config.domain || {};
    set('domain', { enabled: !!d.enabled, url: String(d.url || '').trim() });
  }
  // Применить Tor/приватность/блокировки к уже открытым сессиям.
  try { reapplySessionSettings(); } catch (e2) {}
  return { ok: true };
});

// Очистка данных: история, пароли, сессия, закладки, загрузки, поисковая история, куки/хранилища
ipcMain.handle('browser:clear-data', async (e, opts) => {
  const result = { ok: true, cleared: [] };
  if (!opts || typeof opts !== 'object') return { ok: false, error: 'bad-args' };
  try {
    // Куки + хранилища (session.clearStorageData) — сессия окна + defaultSession + все окна
    if (opts.cookies) {
      const sessions = [];
      const win = BrowserWindow.fromWebContents(e.sender);
      if (win && !win.isDestroyed()) sessions.push(win.webContents.session);
      sessions.push(session.defaultSession);
      for (const w of BrowserWindow.getAllWindows()) {
        if (w && !w.isDestroyed() && !sessions.includes(w.webContents.session)) sessions.push(w.webContents.session);
      }
      for (const s of sessions) {
        try {
          await s.clearStorageData({ storages: ['cookies', 'localStorage', 'sessionStorage', 'indexedDB', 'cache'] });
        } catch (e2) {
          console.error('[MAIN] Ошибка очистки хранилища сессии:', e2 && e2.message);
        }
      }
      result.cleared.push('cookies');
    }
    if (opts.history) { browserHistory.clear(); result.cleared.push('history'); }
    if (opts.passwords) { passwordManager.data = []; passwordManager.save(); result.cleared.push('passwords'); }
    if (opts.session) { sessionManager.clearSession(); result.cleared.push('session'); }
    if (opts.bookmarks) {
      for (const node of [...bookmarks.getAll()]) {
        try { bookmarks.removeBookmark(node.id); } catch {}
        if (node.children) for (const c of node.children) { try { bookmarks.removeBookmark(c.id); } catch {} }
      }
      result.cleared.push('bookmarks');
    }
    if (opts.downloads) { downloads.clearCompleted(); result.cleared.push('downloads'); }
    if (opts.searchHistory) { searchHistory.clear(); result.cleared.push('search-history'); }
  } catch (err) {
    console.error('[MAIN] Ошибка очистки данных:', err && err.message);
    return { ok: false, error: err && err.message ? err.message : 'clear-error' };
  }
  return result;
});

ipcMain.handle('browser:new-window', (e, { url, tor, incognito }) => {
  try {
    // Новое окно = новое окно; не подменяем open-new-tab в текущем окне.
    createWindow({ url, tor, incognito: !!incognito });
  } catch (e2) {
    console.error('[MAIN] Ошибка создания окна:', e2.message);
  }
});

ipcMain.handle('browser:open-external', (e, url) => {
  if (!app.isReady() || BrowserWindow.getAllWindows().length === 0) return;
  try {
    const u = new URL(url);
    // Allowlist: только http/https — блокируем file:, data:, javascript:, mailto: и т.п.
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
    shell.openExternal(url);
  } catch (e2) {
    console.error('[MAIN] Ошибка открытия внешнего URL:', e2.message);
  }
});

// (локальные прикрепления убраны)
// Скриншот страницы/области: capturePage + сохранение в userData/screenshots + клипборд
ipcMain.handle('browser:screenshot', async (e, { id, rect }) => {
  try {
    let wc = id ? webContents.fromId(id) : null;
    if (!wc) wc = webContents.getFocusedWebContents();
    if (!wc) return { error: 'no-webview' };
    let img;
    for (let attempt = 0; attempt < 5; attempt++) {
      img = rect ? await wc.capturePage(rect) : await wc.capturePage();
      const sz = img.getSize();
      if (sz.width > 0 && sz.height > 0) break;
      if (attempt === 4) break;
      await new Promise((r) => setTimeout(r, 400));
    }
    const size = img.getSize();
    if (!size.width || !size.height) return { error: 'empty-capture' };
    const fs = require('node:fs');
    const userData = app.getPath('userData');
    const dir = path.join(userData, 'screenshots');
    fs.mkdirSync(dir, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `Mix-${ts}.png`;
    const filePath = path.join(dir, fileName);
    fs.writeFileSync(filePath, img.toPNG());
    try { clipboard.writeImage(img); } catch (e2) { console.error('[MAIN] Ошибка клипборда:', e2 && e2.message); }
    return { path: filePath, fileName, width: size.width, height: size.height };
  } catch (err) {
    console.error('[MAIN] Ошибка скриншота:', err && err.message);
    return { error: err && err.message ? err.message : 'screenshot-error' };
  }
});

// --- Импорт/экспорт данных (закладки, история, пароли) ---
const IE_KINDS = ['bookmarks', 'history', 'passwords'];

function ieCsvEscape(v) {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function ieBookmarksToCsv(items) {
  const rows = ['url,title'];
  for (const node of items || []) {
    if (node && !node.isFolder && typeof node.url === 'string') {
      rows.push(ieCsvEscape(node.url) + ',' + ieCsvEscape(node.title || ''));
    }
  }
  return rows.join('\n') + '\n';
}

function ieHistoryToCsv(items) {
  const rows = ['url,title,lastVisit,visitCount'];
  for (const h of items || []) {
    if (!h || typeof h.url !== 'string') continue;
    rows.push(ieCsvEscape(h.url) + ',' + ieCsvEscape(h.title || '') + ',' + (h.lastVisit || '') + ',' + (h.visitCount || 1));
  }
  return rows.join('\n') + '\n';
}

function iePasswordsToCsv(items) {
  const rows = ['origin,username,password,siteName'];
  for (const p of items || []) {
    if (!p || typeof p.origin !== 'string' || typeof p.username !== 'string') continue;
    rows.push(ieCsvEscape(p.origin) + ',' + ieCsvEscape(p.username) + ',' + ieCsvEscape(p.password || '') + ',' + ieCsvEscape(p.siteName || ''));
  }
  return rows.join('\n') + '\n';
}

function ieParseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const flushRow = () => {
    row.push(field);
    if (row.some((c) => c !== '')) rows.push(row);
    row = [];
    field = '';
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      flushRow();
    } else {
      field += ch;
    }
  }
  flushRow();
  return rows;
}

function ieParseDate(s) {
  if (!s || typeof s !== 'string') return undefined;
  const t = Date.parse(s);
  if (!isNaN(t)) return t;
  const trimmed = s.trim();
  if (/^\d{10,13}$/.test(trimmed)) return Number(trimmed);
  return undefined;
}

function ieExportBookmarksData() {
  const items = bookmarks.data.root.children.map((c) => JSON.parse(JSON.stringify(c || {})));
  return { type: 'mix-bookmarks', version: 1, exportedAt: new Date().toISOString(), items };
}

function ieExportHistoryData() {
  return { type: 'mix-history', version: 1, exportedAt: new Date().toISOString(), items: browserHistory.data.map((h) => ({ ...h })) };
}

function ieExportPasswordsData() {
  const items = passwordManager.data.map((p) => {
    let password = '';
    try { password = decryptValue(p.encrypted); } catch { password = ''; }
    return {
      origin: p.origin,
      username: p.username,
      password,
      siteName: p.siteName,
      favicon: p.favicon,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    };
  });
  return { type: 'mix-passwords', version: 1, exportedAt: new Date().toISOString(), items };
}

function ieImportBookmarks(items) {
  const walk = (list, folderId) => {
    let count = 0;
    for (const node of list || []) {
      if (!node || typeof node !== 'object') continue;
      if (node.isFolder) {
        const folder = bookmarks.createFolder(node.title || 'Папка', folderId);
        if (folder) count += 1 + walk(node.children, folder.id);
      } else if (typeof node.url === 'string') {
        let res = null;
        try { res = bookmarks.addBookmark(node.url, node.title || '', folderId); } catch { res = null; }
        if (res && res.success) count++;
      }
    }
    return count;
  };
  return { ok: true, count: walk(items, 'root') };
}

function ieImportHistory(items) {
  let count = 0;
  for (const item of items || []) {
    if (item && typeof item === 'object' && typeof item.url === 'string') {
      const res = browserHistory.importEntry(item);
      if (res && res.ok) count++;
    }
  }
  return { ok: true, count };
}

function ieImportPasswords(items) {
  let count = 0;
  for (const item of items || []) {
    if (!item || typeof item !== 'object') continue;
    const { origin, username, password } = item;
    if (typeof origin !== 'string' || typeof username !== 'string' || typeof password !== 'string') continue;
    if (!origin || !username) continue;
    try { new URL(origin); } catch { continue; }
    try {
      const res = passwordManager.setPassword(origin, username, password, {
        siteName: item.siteName || origin,
        favicon: item.favicon || null,
        createdAt: item.createdAt || undefined,
      });
      if (res && res.success) count++;
    } catch { /* пропуск невалидных */ }
  }
  return { ok: true, count };
}

function ieParseImportFile(kind, text) {
  let items;
  try {
    const data = JSON.parse(text);
    const expectedType = { bookmarks: 'mix-bookmarks', history: 'mix-history', passwords: 'mix-passwords' }[kind];
    if (data && typeof data === 'object' && data.type && data.type !== expectedType) {
      return { ok: false, error: 'invalid-format' };
    }
    if (Array.isArray(data)) {
      items = data;
    } else if (data && Array.isArray(data.items)) {
      items = data.items;
    } else if (kind === 'bookmarks' && data && data.root && data.root.children) {
      items = data.root.children;
    } else {
      return { ok: false, error: 'invalid-format' };
    }
  } catch {
    const rows = ieParseCsv(text);
    if (!rows.length) return { ok: false, error: 'invalid-format' };
    const body = rows.slice(1);
    if (kind === 'bookmarks') {
      items = body.filter((r) => r.length && r[0]).map((r) => ({ url: r[0], title: r[1] }));
    } else if (kind === 'history') {
      items = body.filter((r) => r.length && r[0]).map((r) => ({
        url: r[0],
        title: r[1],
        visitCount: parseInt(r[3] || '1', 10) || 1,
        lastVisit: ieParseDate(r[2]),
        firstVisit: ieParseDate(r[2]),
      }));
    } else {
      items = body.filter((r) => r.length && r[0] && r[1]).map((r) => ({
        origin: r[0],
        username: r[1],
        password: r[2] || '',
        siteName: r[3],
      }));
    }
    if (!items.length) return { ok: false, error: 'invalid-format' };
  }
  if (kind === 'bookmarks') return ieImportBookmarks(items);
  if (kind === 'history') return ieImportHistory(items);
  return ieImportPasswords(items);
}

async function ieExportData(kind, format, event, savePath) {
  if (!IE_KINDS.includes(kind) || !['json', 'csv'].includes(format)) return { ok: false, error: 'bad-args' };
  let filename, text, count;
  try {
    let data;
    if (kind === 'bookmarks') {
      data = ieExportBookmarksData();
      filename = 'mix-bookmarks';
    } else if (kind === 'history') {
      data = ieExportHistoryData();
      filename = 'mix-history';
    } else {
      data = ieExportPasswordsData();
      filename = 'mix-passwords';
    }
    count = data.items.length;
    text = format === 'csv'
      ? (kind === 'bookmarks' ? ieBookmarksToCsv(data.items) : kind === 'history' ? ieHistoryToCsv(data.items) : iePasswordsToCsv(data.items))
      : JSON.stringify(data, null, 2);
  } catch {
    return { ok: false, error: 'export-error' };
  }
  if (savePath) {
    try { fs.writeFileSync(savePath, text); } catch { return { ok: false, error: 'write-error' }; }
    return { ok: true, filePath: savePath, count, format };
  }
  const win = (event && BrowserWindow.fromWebContents(event.sender)) || BrowserWindow.getAllWindows()[0];
  const ext = format === 'csv' ? '.csv' : '.json';
  const filters = [{ name: format === 'csv' ? 'CSV' : 'JSON', extensions: [format] }];
  const res = await dialog.showSaveDialog(win, { defaultPath: filename + ext, filters });
  if (res.canceled || !res.filePath) return { ok: false, canceled: true };
  fs.writeFileSync(res.filePath, text);
  return { ok: true, filePath: res.filePath, count, format };
}

async function ieImportData(kind, event, filePath) {
  if (!IE_KINDS.includes(kind)) return { ok: false, error: 'bad-args' };
  let text;
  if (typeof filePath === 'string' && filePath) {
    try { text = fs.readFileSync(filePath, 'utf-8'); } catch { return { ok: false, error: 'read-error' }; }
  } else {
    const win = (event && BrowserWindow.fromWebContents(event.sender)) || BrowserWindow.getAllWindows()[0];
    const filters = kind === 'bookmarks'
      ? [{ name: 'Закладки (JSON, CSV, HTML)', extensions: ['json', 'csv', 'html', 'htm'] }]
      : [{ name: 'Импортируемые данные', extensions: ['json', 'csv'] }];
    const res = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters,
    });
    if (res.canceled || res.filePaths.length === 0) return { ok: false, canceled: true };
    try { text = fs.readFileSync(res.filePaths[0], 'utf-8'); } catch { return { ok: false, error: 'read-error' }; }
  }
  // Импорт закладок в формате Netscape Bookmark File (Chrome/Firefox/Edge HTML)
  if (kind === 'bookmarks' && /<DL>/i.test(text) && /<A\s+HREF=/i.test(text)) {
    const items = ieParseBookmarksHtml(text);
    if (!items.length) return { ok: false, error: 'invalid-format' };
    return ieImportBookmarks(items);
  }
  return ieParseImportFile(kind, text);
}

function ieParseBookmarksHtml(text) {
  const cheerio = require('cheerio');
  const $ = cheerio.load(text);
  const parseDl = (dl) => {
    const items = [];
    $(dl).children('dt').each((i, dt) => {
      const $dt = $(dt);
      const h3 = $dt.find('h3').first();
      const a = $dt.find('a').first();
      if (h3.length) {
        const title = h3.text().trim() || 'Папка';
        const nextDl = $dt.nextAll('dl').first();
        const children = nextDl.length ? parseDl(nextDl) : [];
        items.push({ title, isFolder: true, children });
      } else if (a.length) {
        const url = a.attr('href');
        if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
          items.push({ url, title: a.text().trim() || url, isFolder: false });
        }
      }
    });
    return items;
  };
  const rootDl = $('dl').first();
  return rootDl.length ? parseDl(rootDl) : [];
}

ipcMain.handle('browser:export-data', (e, { kind, format, savePath }) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  return ieExportData(kind, format, e, savePath);
});
ipcMain.handle('browser:import-data', (e, { kind, filePath }) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  return ieImportData(kind, e, filePath);
});
ipcMain.handle('browser:history-remove-entry', (e, { url }) => {
  if (typeof url === 'string') browserHistory.removeEntry(url);
  return true;
});

// Добавить посещение из renderer (webview), а не только shell.
ipcMain.handle('browser:history-add', (e, { url, title, duration } = {}) => {
  try {
    if (typeof url === 'string' && isBrowserUrl(url)) {
      browserHistory.addVisit(url, typeof title === 'string' ? title : '', typeof duration === 'number' ? duration : 0);
      trackVisit(url, typeof title === 'string' ? title : '');
      return true;
    }
  } catch (e2) {}
  return false;
});

ipcMain.handle('browser:tor-status', () => {
  const net = require('node:net');
  const parts = get('torProxy').split(':');
  const port = parseInt(parts[parts.length - 1] || '9050', 10);
  const host = parts[0] || '127.0.0.1';

  return new Promise((resolve) => {
    const socket = new net.Socket();
    let resolved = false;
    const timeout = setTimeout(() => {
      resolved = true;
      socket.destroy();
      resolve({ available: false, enabled: get('torEnabled'), proxy: get('torProxy') });
    }, 2500);

    socket.on('connect', () => {
      resolved = true;
      clearTimeout(timeout);
      socket.destroy();
      resolve({ available: true, enabled: get('torEnabled'), proxy: get('torProxy') });
    });
    socket.on('error', () => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeout);
        resolve({ available: false, enabled: get('torEnabled'), proxy: get('torProxy') });
      }
    });
    socket.connect(port, host);
  });
});

ipcMain.handle('browser:platform', () => process.platform);
ipcMain.handle('browser:app-version', () => ({ version: app.getVersion(), isPackaged: app.isPackaged }));

// --- Автообновление ---
const { checkForUpdates, downloadUpdate, installUpdate } = require('./scripts/auto-updater');

ipcMain.handle('update:check', () => checkForUpdates());
ipcMain.handle('update:download', (e, url) => downloadUpdate(url));
ipcMain.handle('update:install', () => installUpdate());

// --- Privacy (renderer-side panel; IPC contract) ---
ipcMain.handle('privacy:show', () => true);
ipcMain.handle('privacy:hide', () => true);

const { searchAnalytics } = require('./search-engine/search-analytics');

function getPrivacyStats() {
  const s = searchAnalytics.getStats();
  return {
    totalSearches: s.totalSearches || 0,
    uniqueQueries: s.uniqueQueries || 0,
    emptyResultsCount: s.emptyResultsCount || 0,
    anonymizeIP: get('anonymizeIP', true),
    noCookies: get('noCookies', true),
    doNotTrack: get('dnt', true),
    safeSearch: get('searchSafeSearch', 'moderate'),
  };
}

ipcMain.handle('privacy:safe-search-change', (e, value) => {
  set('searchSafeSearch', value);
  return { ok: true, safeSearch: value };
});
ipcMain.handle('privacy:no-cookies-change', (e, value) => {
  set('noCookies', value);
  return { ok: true, noCookies: value };
});
ipcMain.handle('privacy:do-not-track-change', (e, value) => {
  set('dnt', value);
  return { ok: true, doNotTrack: value };
});
ipcMain.handle('privacy:ip-anonymize-change', (e, value) => {
  set('anonymizeIP', value);
  return { ok: true, anonymizeIP: value };
});
ipcMain.handle('privacy:stats-request', (e) => {
  return getPrivacyStats();
});
ipcMain.handle('mobile:camera-capture', async (event, options) => {
  try {
    // Capacitor Camera integration
    // const photo = await Camera.getPhoto({
    //   quality: options.quality || 80,
    //   allowEditing: options.allowEditing || true,
    //   targetWidth: options.targetWidth || 640,
    //   targetHeight: options.targetHeight || 480,
    //   saveToPhotoAlbum: options.saveToPhotoAlbum || true
    // });
    return { success: true, photoData: 'placeholder://photo-data' };
  } catch (error) {
    console.error('[Main] Camera capture error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('mobile:filesystem-read-directory', async (event, directoryPath) => {
  try {
    // Capacitor Filesystem integration
    // const files = await Filesystem.readDirectory({ path: directoryPath });
    return { success: true, files: [] };
  } catch (error) {
    console.error('[Main] Filesystem read directory error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('mobile:filesystem-read-file', async (event, filePath) => {
  try {
    // Capacitor Filesystem integration
    // const content = await Filesystem.readFile({ path: filePath });
    return { success: true, content: '' };
  } catch (error) {
    console.error('[Main] Filesystem read file error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('browser:save-window-state', (e, arg) => {
  // Поддерживать {id,state} и raw state.
  const state = arg && arg.state !== undefined ? arg.state : arg;
  set('windowState', state);
  return { ok: true };
});

// ============================================================================
// IPC: Password Manager
// ============================================================================

// ============================================================================
// Master password (опциональная разблокировка менеджера паролей)
// ============================================================================
let _passwordsUnlocked = false;
function hasMasterPassword() { return !!get('passwordMaster', null); }
function isPasswordsUnlocked() { return !hasMasterPassword() || _passwordsUnlocked; }
function hashMasterPassword(pw, saltHex) {
  return nodeCrypto.scryptSync(String(pw), Buffer.from(saltHex, 'hex'), 32).toString('hex');
}
function setMasterPassword(pw) {
  if (!pw || typeof pw !== 'string') return false;
  const salt = nodeCrypto.randomBytes(16).toString('hex');
  set('passwordMaster', { salt, hash: hashMasterPassword(pw, salt) });
  _passwordsUnlocked = true;
  return true;
}
function clearMasterPassword() { set('passwordMaster', null); _passwordsUnlocked = true; return true; }
function unlockPasswords(pw) {
  const m = get('passwordMaster', null);
  if (!m) { _passwordsUnlocked = true; return true; }
  try {
    const a = Buffer.from(hashMasterPassword(pw, m.salt), 'hex');
    const b = Buffer.from(m.hash, 'hex');
    const ok = a.length === b.length && nodeCrypto.timingSafeEqual(a, b);
    if (ok) _passwordsUnlocked = true;
    return ok;
  } catch { return false; }
}
function lockPasswords() { _passwordsUnlocked = false; }

// Get all saved passwords (metadata only, encrypted values not exposed)
ipcMain.handle('browser:passwords-list', (e) => {
  if (!isTrustedShellSender(e)) return [];
  if (!isPasswordsUnlocked()) return [];
  return passwordManager.listPasswords();
});

// Get password (requires authentication)
ipcMain.handle('browser:password-get', (e, { origin, username }) => {
  if (!isTrustedShellSender(e)) return { success: false, error: 'forbidden' };
  if (!isPasswordsUnlocked()) return { success: false, error: 'locked' };
  const password = passwordManager.getPassword(origin, username);
  return { success: !!password, password };
});

// Save password
ipcMain.handle('browser:password-set', (e, { origin, username, password }) => {
  if (!isTrustedShellSender(e)) return { success: false, error: 'forbidden' };
  if (!isPasswordsUnlocked()) return { success: false, error: 'locked' };
  if (!origin || !username || !password) {
    return { success: false, error: 'Invalid data' };
  }
  return passwordManager.setPassword(origin, username, password);
});

// Delete password
ipcMain.handle('browser:password-delete', (e, { origin, username }) => {
  if (!isTrustedShellSender(e)) return { success: false, error: 'forbidden' };
  if (!isPasswordsUnlocked()) return { success: false, error: 'locked' };
  passwordManager.deletePassword(origin, username);
  return { success: true };
});

// Generate secure password
ipcMain.handle('browser:password-generate', (e, { length }) => {
  return { password: passwordManager.generateSecurePassword(length || 16) };
});

// Clear all passwords (with confirmation)
ipcMain.handle('browser:passwords-clear', async (e) => {
  if (!isTrustedShellSender(e)) return { success: false, error: 'forbidden' };
  if (!isPasswordsUnlocked()) return { success: false, error: 'locked' };
  const result = await dialog.showMessageBox({
    type: 'warning',
    title: 'Clear Passwords',
    message: 'Delete all saved passwords?',
    buttons: ['Delete All', 'Cancel'],
  });
  if (result.response === 0) {
    passwordManager.data = [];
    passwordManager.save();
    return { success: true };
  }
  return { success: false };
});

// ============================================================================
// IPC: Master password (lock/unlock password manager)
// ============================================================================
ipcMain.handle('browser:password-master-set', (e, { password } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  return { ok: setMasterPassword(password) };
});
ipcMain.handle('browser:password-master-clear', (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  return { ok: clearMasterPassword() };
});
ipcMain.handle('browser:password-unlock', (e, { password } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  return { ok: unlockPasswords(password) };
});
ipcMain.handle('browser:password-lock', (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  lockPasswords(); return { ok: true };
});
ipcMain.handle('browser:password-lock-status', (e) => ({
  hasMasterPassword: hasMasterPassword(),
  unlocked: isPasswordsUnlocked(),
}));

// ============================================================================
// IPC: History
// ============================================================================

// Get history entries
ipcMain.handle('browser:history-get', (e, { search, limit, domain } = {}) => {
  if (search) {
    return browserHistory.search(search, limit || 50);
  }
  if (domain) {
    return browserHistory.getByDomain(domain, limit || 20);
  }
  return browserHistory.getRecent(limit || 50);
});

// Get history stats
ipcMain.handle('browser:history-stats', () => {
  return browserHistory.getStats();
});

// Clear history
ipcMain.handle('browser:history-clear', async () => {
  const result = await dialog.showMessageBox({
    type: 'warning',
    title: 'Clear History',
    message: 'Delete all browsing history?',
    buttons: ['Delete All', 'Cancel'],
  });
  if (result.response === 0) {
    browserHistory.clear();
    return { success: true };
  }
  return { success: false };
});

// Track history visits
const historyTrackingMap = new Map();
function trackVisit(url, title) {
  const key = url;
  const now = Date.now();
  if (historyTrackingMap.has(key)) {
    const prev = historyTrackingMap.get(key);
    const duration = now - prev.startTime;
    if (duration > 1000) { // Only count if > 1 second
      browserHistory.addVisit(url, prev.title || title, duration);
    }
  }
  historyTrackingMap.set(key, { startTime: now, title });
}

// ============================================================================
// IPC: Bookmarks
// ============================================================================

// Get all bookmarks
ipcMain.handle('browser:bookmarks-list', () => {
  return bookmarks.getAll();
});

// Search bookmarks
ipcMain.handle('browser:bookmarks-search', (e, { query }) => {
  return bookmarks.search(query);
});

// Add bookmark
ipcMain.handle('browser:bookmarks-add', (e, { url, title, folderId }) => {
  return bookmarks.addBookmark(url, title, folderId || 'root');
});

// Create bookmark folder
ipcMain.handle('browser:bookmarks-create-folder', (e, { name, parentId }) => {
  return bookmarks.createFolder(name, parentId || 'root');
});

// Remove bookmark/folder
ipcMain.handle('browser:bookmarks-remove', (e, { id }) => {
  bookmarks.removeBookmark(id);
  return { success: true };
});

// Move bookmark to folder
ipcMain.handle('browser:bookmarks-move', (e, { id, folderId }) => {
  return { success: bookmarks.moveToFolder(id, folderId) };
});

// Toggle folder expanded
ipcMain.handle('browser:bookmarks-toggle', (e, { id }) => {
  bookmarks.toggleFolder(id);
  return { success: true };
});

// ============================================================================
// IPC: Permissions (per-site policy)
// ============================================================================
// Сенситивные IPC только оболочке (`isTrustedShellSender`); webview-страницы не могут сами выдать права.
ipcMain.handle('browser:permission-get', (e, { origin, permission } = {}) => ({
  granted: isPermissionGranted(origin, permission),
}));
ipcMain.handle('browser:permission-set', (e, { origin, permission, granted } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  return { ok: setSitePermission(origin, permission, !!granted) };
});
ipcMain.handle('browser:permission-list', (e, { origin } = {}) => {
  const sp = get('sitePermissions', {}) || {};
  if (origin) { const o = normalizeOrigin(origin); return { origin: o, permissions: sp[o] || {} }; }
  return { sitePermissions: sp };
});
ipcMain.handle('browser:permission-clear', (e, { origin } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const sp = { ...(get('sitePermissions', {}) || {}) };
  if (origin) { delete sp[normalizeOrigin(origin)]; set('sitePermissions', sp); }
  else { set('sitePermissions', {}); }
  return { ok: true };
});

// ============================================================================
// IPC: Downloads
// ============================================================================

// Favicon proxy: тянем иконку сайта в main (обход CSP img-src + не светим запрос в shell),
// проверяем схему/content-type/размер, возвращаем data: URL.
ipcMain.handle('browser:favicon', async (e, { url } = {}) => {
  try {
    if (!url || !/^https?:\/\//i.test(url)) return { ok: false };
    if (typeof net === 'undefined' || !net || typeof net.fetch !== 'function') return { ok: false };
    const res = await net.fetch(url, { redirect: 'follow' });
    if (!res || !res.ok) return { ok: false };
    const ct = ((res.headers && res.headers.get('content-type')) || '').split(';')[0].trim().toLowerCase();
    if (!ct.startsWith('image/')) return { ok: false };
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > 512 * 1024) return { ok: false };
    return { ok: true, dataUrl: `data:${ct || 'image/x-icon'};base64,${buf.toString('base64')}` };
  } catch {
    return { ok: false };
  }
});

// List downloads
ipcMain.handle('browser:downloads-list', () => {
  return {
    active: downloads.getActiveDownloads(),
    completed: downloads.getCompletedDownloads(),
  };
});

// Add download
ipcMain.handle('browser:downloads-add', (e, { url, filename, size }) => {
  return downloads.addDownload(url, filename, size);
});

// Update download progress
ipcMain.handle('browser:downloads-update', (e, { id, percent, status }) => {
  downloads.updateProgress(id, percent, status);
  return { success: true };
});

// Remove download
ipcMain.handle('browser:downloads-remove', (e, { id }) => {
  downloads.removeDownload(id);
  return { success: true };
});

// Open downloaded file with system handler
ipcMain.handle('browser:downloads-open', async (e, { id }) => {
  const dl = downloads.getDownload(id);
  if (!dl || !dl.savePath) return { ok: false, error: 'no-file' };
  if (!fs.existsSync(dl.savePath)) return { ok: false, error: 'file-not-found' };
  try {
    const err = await shell.openPath(dl.savePath);
    return err ? { ok: false, error: err } : { ok: true };
  } catch (e2) {
    return { ok: false, error: e2 && e2.message ? e2.message : 'open-failed' };
  }
});

// Reveal downloaded file in its folder
ipcMain.handle('browser:downloads-show-in-folder', (e, { id }) => {
  const dl = downloads.getDownload(id);
  if (!dl || !dl.savePath) return { ok: false, error: 'no-file' };
  if (!fs.existsSync(dl.savePath)) return { ok: false, error: 'file-not-found' };
  try {
    shell.showItemInFolder(dl.savePath);
    return { ok: true };
  } catch (e2) {
    return { ok: false, error: e2 && e2.message ? e2.message : 'reveal-failed' };
  }
});

// Clear completed downloads
ipcMain.handle('browser:downloads-clear', () => {
  downloads.clearCompleted();
  return { success: true };
});

// --- Пауза / возобновление / отмена активной загрузки ---
ipcMain.handle('browser:downloads-pause', (e, { id } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const item = activeDownloadItems.get(id);
  if (!item) return { ok: false, error: 'not-active' };
  try { item.pause(); } catch (e2) { return { ok: false, error: e2 && e2.message ? e2.message : 'pause-failed' }; }
  downloads.setPaused(id, true);
  broadcastToShells('downloads:updated', { active: downloads.getActiveDownloads(), completed: downloads.getCompletedDownloads() });
  return { ok: true };
});
ipcMain.handle('browser:downloads-resume', (e, { id } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const item = activeDownloadItems.get(id);
  if (!item) return { ok: false, error: 'not-active' };
  try { item.resume(); } catch (e2) { return { ok: false, error: e2 && e2.message ? e2.message : 'resume-failed' }; }
  downloads.setPaused(id, false);
  broadcastToShells('downloads:updated', { active: downloads.getActiveDownloads(), completed: downloads.getCompletedDownloads() });
  return { ok: true };
});
ipcMain.handle('browser:downloads-cancel', (e, { id } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const item = activeDownloadItems.get(id);
  if (!item) return { ok: false, error: 'not-active' };
  try { item.cancel(); } catch (e2) { /* ignore */ }
  activeDownloadItems.delete(id);
  broadcastToShells('downloads:updated', { active: downloads.getActiveDownloads(), completed: downloads.getCompletedDownloads() });
  return { ok: true };
});

// ============================================================================
// IPC: Search History
// ============================================================================

// Get search history
ipcMain.handle('browser:search-history-get', (e, { query, limit }) => {
  return searchHistory.getSuggestions(query, limit || 10);
});

// Add search history
ipcMain.handle('browser:search-history-add', (e, { query, resultCount, source }) => {
  searchHistory.add(query, resultCount, source);
  return { success: true };
});

// Clear search history
ipcMain.handle('browser:search-history-clear', () => {
  searchHistory.clear();
  return { success: true };
});

// ============================================================================
// IPC: Session Restore
// ============================================================================

// Save current session (for restore on next launch)
ipcMain.handle('browser:session-save', (e, { tabs }) => {
  // Инкогнито-вкладки не сохраняются; чиним некорректные URL (например, мёртвые домены из прошлых сессий)
  const clean = (tabs || []).filter((t) => !t.incognito);
  const valid = clean.filter((t) => isBrowserUrl(t && t.url));
  const dropped = clean.length - valid.length;
  if (dropped > 0) console.log(`[MAIN] Session save: dropped ${dropped} invalid tab(s)`);
  sessionManager.saveSession(valid);
  return { success: true };
});

// Get saved session
ipcMain.handle('browser:session-get', () => {
  return sessionManager.getSession();
});

// Clear session
ipcMain.handle('browser:session-clear', () => {
  sessionManager.clearSession();
  return { success: true };
});

// Навигация по истории (для клика на историческую запись)
ipcMain.handle('browser:load-history-url', (e, { url }) => {
  if (!url || !isBrowserUrl(url)) return { success: false };
  // Открываем во вкладке браузера, а не заменяем shell UI.
  const win = BrowserWindow.getAllWindows()[0];
  if (!win) return { success: false };
  if (/^(https?:|about:)/i.test(url)) {
    try { win.webContents.send('open-new-tab', url); } catch {}
  } else {
    try { win.webContents.send('open-new-tab', url); } catch {}
  }
  return { success: true };
});

// ============================================================================
// IPC: Privacy Features
// ============================================================================

// Utility: encrypt/decrypt values
ipcMain.handle('browser:crypto-encrypt', (e, { value }) => {
  return encryptValue(value);
});
ipcMain.handle('browser:crypto-decrypt', (e, { encrypted }) => {
  if (!isTrustedShellSender(e)) return null;
  return decryptValue(encrypted);
});

// Копирование в системный буфер (без выдачи разрешений webview-страницам).
ipcMain.handle('browser:clipboard-write', (e, text) => {
  try {
    if (typeof text === 'string' && text.length <= 8192) {
      clipboard.writeText(text);
      return { ok: true };
    }
  } catch { /* ignore */ }
  return { ok: false };
});

// Протокол mix:// для локальных ресурсов.
protocol.registerSchemesAsPrivileged([{ scheme: 'mix', privileges: { standard: true, secure: true, supportFetchAPI: true, bypassCSP: false, stream: false } }]);
app.whenReady().then(() => {
  try {
    protocol.handle('mix', (request) => {
      const { pathname } = new URL(request.url);
      const clean = pathname.replace(/^\/+/, '');
      const baseDir = __dirname;
      const filePath = path.normalize(path.join(baseDir, clean));
      if (!filePath.startsWith(baseDir)) return new Response('forbidden', { status: 403 });
      return new Response(fs.readFileSync(filePath), { headers: { 'Content-Type': 'text/plain' } });
    });
  } catch (e2) { console.error('[MAIN] mix protocol handler:', e2 && e2.message); }
});
