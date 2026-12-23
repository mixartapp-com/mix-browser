const { app, BrowserWindow, ipcMain, session, shell, Menu, protocol, dialog, clipboard, nativeImage, webContents, net, crashReporter, WebContentsView } = require('electron');
const nodeCrypto = require('node:crypto');
const crypto = require('crypto');
const path = require('node:path');
const https = require('node:https');
const tls = require('node:tls');
const fs = require('node:fs');
const zlib = require('node:zlib');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { fork } = require('node:child_process');
// Своё хранилице на config.json (electron-store v12 — чистый ESM, main у нас CJS).
const Store = require('./scripts/config-store');
const profiles = require('./scripts/profiles');
const { stripTrackingParams, createBlockMatcher } = require('./scripts/url-cleaner');
const profileSync = require('./scripts/profile-sync');
const { isThirdParty, siteKey: cookieSiteKey } = require('./scripts/cookie-policy');
const crashReport = require('./scripts/crash-report');
const { validatePack } = require('./scripts/lang-pack');
const clearOnExitMod = require('./scripts/clear-on-exit');
const proxyConfigMod = require('./scripts/proxy-config');
const { PRIVACY_PRESETS, normalizePrivacyProfile, normalizeReferrerPolicy, applyReferrerPolicy } = require('./scripts/referrer-policy');
const { CHROME_MAJOR, buildUserAgent, chromeClientHints } = require('./scripts/ua');
const { isAuthUrl } = require('./scripts/auth-policy');
const { extractZip } = require('./scripts/crx');
const fpPolicy = require('./scripts/fingerprint-policy');
const containersMod = require('./scripts/containers');
const namedSessionsMod = require('./scripts/named-sessions');
const filterMod = require('./scripts/filter-lists');
const translateUtils = require('./scripts/translate-utils');
const versionCompare = require('./scripts/version-compare');
const onionMod = require('./scripts/onion');
const searchEnginesMod = require('./scripts/search-engines');
const playlistStore = require('./scripts/playlist-store');
const importMod = require('./scripts/import-browsers');
const addressMod = require('./scripts/address-autofill');
const forgetMod = require('./scripts/forget-policy');
// node:sqlite есть в Node 24 (Electron); без него импорт истории из sqlite недоступен.
let DatabaseSync = null;
try { ({ DatabaseSync } = require('node:sqlite')); } catch { /* ignore */ }
const privacyStatsMod = require('./scripts/privacy-stats');

// --- Профили: выбираем каталог данных и session-партицию ДО создания Store и сессий ---
// profiles.json живёт в базовом userData; default-профиль сохраняет исторические пути.
const PROFILE_BASE = profiles.baseDir(app);
const PROFILE_STATE = profiles.load(PROFILE_BASE);
const ACTIVE_PROFILE = profiles.activeProfile(PROFILE_STATE);
const PROFILE_PATHS = profiles.pathsFor(PROFILE_BASE, ACTIVE_PROFILE.id);
try {
  if (app.getPath('userData') !== PROFILE_PATHS.userData) app.setPath('userData', PROFILE_PATHS.userData);
} catch (e2) { console.error('[MAIN] Ошибка каталога профиля:', e2 && e2.message); }
process.env.MIX_USER_DATA_DIR = PROFILE_PATHS.featuresData;

const { setupAutoUpdater } = require('./scripts/auto-updater');
const { securityConfig } = require('./search-engine/security.config');
const {
  passwordManager, noteManager, otpManager, browserHistory, bookmarks, downloads, readingList,
  searchHistory, sessionManager, encryptValue, decryptValue,
  getKey: getDataKey, vaultExists, readVault, writeVault, removeVault,
  wrapDataKey, unwrapDataKey, setVaultKey, clearVaultKey, storeOsKey, removeOsKey,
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
  // Ротация логов: держим 10 свежих файлов и удаляем старше 14 дней.
  try {
    const entries = fs.readdirSync(logDir)
      .filter((f) => /^mix-console-.*\.log$/.test(f))
      .map((f) => ({ f, t: fs.statSync(path.join(logDir, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
    entries.forEach((entry, i) => {
      if (i >= 10 || entry.t < cutoff) {
        try { fs.rmSync(path.join(logDir, entry.f), { force: true }); } catch { /* ignore */ }
      }
    });
  } catch { /* ignore */ }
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
        MIX_TOR_PROXY: torProxyEnv(),
        MIX_AI_ENDPOINT: String(get('aiEndpoint') || ''),
        MIX_AI_KEY: String(get('aiApiKey') || ''),
        MIX_AI_MODEL: String(get('aiModel') || 'gpt-4o-mini'),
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
        MIX_TOR_PROXY: torProxyEnv(),
        MIX_AI_ENDPOINT: String(get('aiEndpoint') || ''),
        MIX_AI_KEY: String(get('aiApiKey') || ''),
        MIX_AI_MODEL: String(get('aiModel') || 'gpt-4o-mini'),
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
  stripTrackingParams: true,
  // Маскируем устаревший Chromium Electron современным Chrome UA.
  spoofUserAgent: true,
  // Чистый вход: document-start preload (window.chrome/userAgentData) всегда,
  // а на auth-хостах дополнительно отключаются спуф/блокировки/срезка кук
  // (scripts/auth-policy.js). Иначе провайдеры блокируют вход ошибкой
  // «This browser or app may not be secure».
  oauthCompat: true,
  // Защита отпечатка: off/standard/strict (scripts/fingerprint-policy.js).
  fingerprintProtection: 'standard',
  forceHttps: true,
  httpsInterstitial: false,
  clearOnExit: false,
  // Категории очистки при выходе; null в store = legacy «всё» (см. clear-on-exit.js).
  clearOnExitCategories: { cookies: true, cache: true, siteData: true, history: true, searchHistory: true, session: true },
  // Прокси: mode выводится из torEnabled, пока явно не задан (proxyMode=null в store).
  // Пароль прокси не синхронизируется и в renderer не отдаётся (только hasProxyPassword).
  proxyProtocol: 'http',
  proxyHost: '',
  proxyPort: 8080,
  proxyBypass: '<local>',
  proxyUser: '',
  proxyPassword: null,
  downloadDir: '',
  askDownloadPath: false,
  noCookies: false,
  blockThirdPartyCookies: false,
  dnt: true,
  // Профиль приватности: standard/strict — пресеты (scripts/referrer-policy.js), custom — ручные переключатели.
  privacyProfile: 'standard',
  referrerPolicy: 'default',
  anonymizeIP: true,
  // Публичный прод-деплой MIX Browser (MIX Search на https://suruuk.ru)
  homepage: 'https://suruuk.ru',
  searchServerUrl: 'https://suruuk.ru',
  // Поисковые движки: встроенные (MIX Search по умолчанию) + свои шаблоны.
  searchEngines: [],
  defaultSearchEngine: 'mix',
  searchEnabled: true,
  searchSuggest: true,
  // Перевод страниц выключен, пока пользователь не укажет сервер LibreTranslate.
  translateEndpoint: '',
  translateApiKey: '',
  translateTarget: 'ru',
  // Без своего LibreTranslate-сервера перевод идёт через публичный API (текст покидает устройство).
  translatePublicFallback: true,
  aiEndpoint: '',
  aiApiKey: '',
  aiModel: 'gpt-4o-mini',
  searchSafeSearch: 'moderate',
  searchRegion: 'ru',
  tabDensity: 'comfortable',
  tabSound: true,
  // По умолчанию при запуске открывается новая вкладка; последнюю сессию
  // восстанавливаем только если пользователь включил это в настройках.
  restoreSession: false,
  memorySaver: true,
  // Лимит памяти (МБ): 0 = авто (~60% ОЗУ); при превышении фоновые вкладки
  // усыпляются. Агрессивный режим сокращает порог простоя.
  memoryLimitMB: 0,
  memoryAggressive: false,
  showBookmarksBar: false,
  dockPanels: false,
  // Боковая панель (Brave Sidebar) с быстрым доступом к панелям.
  showSidebar: true,
  // «Забыть сайт»: очистка данных origin при уходе. Посайтовые отметки важнее
  // глобального переключателя.
  forgetOnLeave: false,
  forgetSites: {},
  newTabMode: 'start',

  syncDir: '',
  crashReportUrl: '',
  webdavUrl: '',
  webdavUser: '',
  webdavPassword: null,
  // Фоновая синхронизация WebDAV (union-слияние, настройки не перезаписываются).
  autoSyncEnabled: false,
  autoSyncIntervalMin: 15,
  syncPassphrase: null,
  theme: 'dark',
  lang: 'ru',
  verticalTabs: false,
  // Доменная оболочка выключена по умолчанию: публичный поисковый сайт
  // (suruuk.ru) не является UI браузера и не должен грузиться в privileged shell.
  domain: { enabled: false, url: '' },
  zenMode: false,
  dnsOverHttps: 'none',
  extensions: [],
  // Автопроверка обновлений расширений из Chrome Web Store при старте.
  extensionsAutoUpdate: true,
  // Автозаполнение сохранённых паролей в формах входа (только разблокированное хранилище).
  passwordAutofill: true,
  // Контейнеры вкладок: [{id, name, color}] — изолированные партиции внутри профиля.
  containers: [],
  // Именованные сессии вкладок: [{id, name, createdAt, tabs:[{url,title,pinned,containerId,proxyMode}]}].
  namedSessions: [],
  // Щит: посайтовые перекрытия глобальных тумблеров (origin → {adBlock, trackerBlock, cookieMode, scripts, httpsUpgrade, fingerprint, aggressive}).
  shields: {},
  // Агрессивный режим щита по умолчанию (посайтово перекрывается).
  aggressiveMode: false,
  // Пользовательские фильтры (ABP-синтаксис) в дополнение к EasyList.
  userFilters: '',
  windowState: { maximized: false, width: 1280, height: 850 },
};

// Seed на жизнь процесса: гостевой preload подмешивает его в шумовые значения,
// чтобы отпечаток был стабилен внутри сессии, но отличался между запусками.
const FP_SEED = crypto.randomBytes(16).toString('hex');

// --- Статистика щита (Brave-стиль: сколько заблокировано и сколько сэкономлено) ---
// Хранится в userData/privacy-stats.json, пишется с задержкой, чтобы блокировки
// на каждый запрос не делали синхронный I/O.
let privacyTotals = null;
let privacySaveTimer = null;
function privacyStatsFile() { return path.join(app.getPath('userData'), 'privacy-stats.json'); }
function loadPrivacyTotals() {
  if (privacyTotals) return privacyTotals;
  try { privacyTotals = privacyStatsMod.sanitizeTotals(JSON.parse(fs.readFileSync(privacyStatsFile(), 'utf8'))); }
  catch { privacyTotals = privacyStatsMod.sanitizeTotals(null); }
  return privacyTotals;
}
function savePrivacyTotals() {
  privacySaveTimer = null;
  if (!privacyTotals) return;
  try {
    const file = privacyStatsFile();
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(privacyTotals), { mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch (e) { console.error('[PRIVACY-STATS] save:', e && e.message); }
}
function recordBlocked(kind, rawUrl) {
  try {
    const est = privacyStatsMod.estimateSaved({ [kind]: 1 });
    const delta = { [kind]: 1, savedBytes: est.bytes, savedMs: est.ms };
    delta.perDay = { [privacyStatsMod.dayKey()]: { [kind]: 1 } };
    try {
      const host = new URL(String(rawUrl || '')).hostname.toLowerCase();
      if (host) delta.byHost = { [host]: 1 };
    } catch { /* ignore */ }
    privacyTotals = privacyStatsMod.mergeTotals(loadPrivacyTotals(), delta);
    if (!privacySaveTimer) {
      privacySaveTimer = setTimeout(savePrivacyTotals, 3000);
      if (privacySaveTimer.unref) privacySaveTimer.unref();
    }
  } catch { /* ignore */ }
}
app.on('before-quit', () => { if (privacySaveTimer) { clearTimeout(privacySaveTimer); savePrivacyTotals(); } });

// URL оболочки браузера (index.html) — открывается в главном окне
function getAppUrl() {
  return pathToFileURL(path.join(__dirname, 'index.html')).href;
}

// Встроенная стартовая страница (светлая, работает офлайн, без поискового сервера)
function getStartPageUrl() {
  const server = String(get('searchServerUrl') || 'https://suruuk.ru').trim().replace(/\/+$/, '');
  const url = pathToFileURL(path.join(__dirname, 'start.html'));
  url.searchParams.set('server', server);
  url.searchParams.set('lang', get('lang') === 'en' ? 'en' : 'ru');
  const domainCfg = get('domain');
  const domain = (domainCfg && domainCfg.enabled) ? String(domainCfg.url || '').trim().replace(/\/+$/, '') : '';
  if (domain) url.searchParams.set('domain', domain);
  try {
    const engine = searchEnginesMod.resolveEngine(get('searchEngines') || [], get('defaultSearchEngine') || 'mix');
    url.searchParams.set('template', searchEnginesMod.templateFor(engine, domain || server));
  } catch { /* ignore */ }
  const totals = loadPrivacyTotals();
  if (totals && (totals.ads || totals.trackers || totals.scripts)) {
    url.searchParams.set('stats', JSON.stringify({ a: totals.ads, t: totals.trackers, b: totals.savedBytes, m: totals.savedMs }));
  }
  return url.href;
}

// Домашняя страница: пользовательская, иначе встроенная ссылка suruuk.ru
function getHomepageUrl() {
  const custom = String(get('homepage') || '').trim();
  // Старый дефолт (поисковый сервер) и локальная файловая start.html больше не считаются
  // настройкой пользователя: домашняя страница = встроенная ссылка https://suruuk.ru.
  const isLegacy = !custom
    || custom === 'http://127.0.0.1:3456/' || custom === 'http://127.0.0.1:3456'
    || (/^file:\/\//i.test(custom) && /start\.html/i.test(custom));
  if (isLegacy) {
    if (custom) { try { set('homepage', 'https://suruuk.ru'); } catch { /* ignore */ } }
    return 'https://suruuk.ru';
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
  const searchBase = String(get('searchServerUrl') || '').trim().replace(/\/+$/, '');
  for (const raw of candidates) {
    if (!raw) continue;
    try {
      const u = new URL(String(raw).trim());
      if (u.protocol !== 'https:' || !u.hostname) continue;
      // Поисковый сайт / домашняя страница не могут быть оболочкой браузера.
      if (searchBase && u.href.replace(/\/+$/, '') === searchBase) {
        try { set('domain', { enabled: false, url: '' }); } catch { /* ignore */ }
        continue;
      }
      return u.href;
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

// Одноразовая миграция «чистого входа»: раньше oauthCompat был выключен по
// умолчанию, а сохранение настроек записывало false в store. Форсим true
// один раз, чтобы существующие пользователи получили фикс авторизации без
// ручных действий; явное выключение после миграции сохраняется.
try {
  if (!store.get('oauthCompatMigratedV2')) {
    set('oauthCompat', true);
    set('oauthCompatMigratedV2', true);
  }
} catch { /* ignore */ }

// --- Отчёты о падениях ---
function crashReportsDir() {
  return path.join(app.getPath('userData'), 'crash-reports');
}
function recordCrash(kind, details) {
  try {
    const report = crashReport.buildCrashReport({ kind, details, version: app.getVersion() });
    crashReport.writeReport(crashReportsDir(), report);
    const target = String(get('crashReportUrl') || '').trim();
    if (/^https?:\/\//i.test(target)) {
      net.fetch(target, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(report),
      }).catch(() => { /* offline */ });
    }
  } catch (e2) { /* ignore */ }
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

// Сохранённое решение пользователя по origin+permission: true / false / undefined (не спрашивали).
function getStoredPermission(origin, permission) {
  const o = normalizeOrigin(origin);
  if (!o) return undefined;
  const sp = get('sitePermissions', {}) || {};
  const entry = sp[o];
  if (!entry || typeof entry[permission] !== 'boolean') return undefined;
  return entry[permission];
}

function permissionLabel(permission) {
  const ru = {
    media: 'камера и микрофон', camera: 'камера', microphone: 'микрофон',
    notifications: 'уведомления', geolocation: 'геолокация',
    clipboardRead: 'чтение буфера обмена', clipboardWrite: 'запись в буфер обмена',
    midi: 'MIDI-устройства', midiSysex: 'MIDI-устройства (sysex)',
    pointerLock: 'захват указателя', openExternal: 'открытие внешнего приложения',
    displayCapture: 'захват экрана', mediaKeySystem: 'DRM-контент',
    idleDetection: 'определение простоя', windowPlacement: 'управление окнами',
  };
  const en = {
    media: 'camera and microphone', camera: 'camera', microphone: 'microphone',
    notifications: 'notifications', geolocation: 'location',
    clipboardRead: 'clipboard read', clipboardWrite: 'clipboard write',
    midi: 'MIDI devices', midiSysex: 'MIDI devices (sysex)',
    pointerLock: 'pointer lock', openExternal: 'opening an external app',
    displayCapture: 'screen capture', mediaKeySystem: 'DRM content',
    idleDetection: 'idle detection', windowPlacement: 'window placement',
  };
  const map = get('lang') === 'en' ? en : ru;
  return map[permission] || permission;
}

// Очередь запросов: один диалог за раз, повторные запросы того же origin+permission ждут ответа.
const pendingPermissionPrompts = new Map();

async function requestSitePermission(wc, permission, details, callback) {
  let origin = '';
  try {
    origin = (details && details.requestingOrigin) || '';
    if (!origin && wc && typeof wc.getURL === 'function') origin = new URL(wc.getURL()).origin;
  } catch { /* ignore */ }

  if (permission === 'fullscreen') { try { callback(true); } catch {} return; }
  // file:// и sandbox-страницы дают origin "null": спрашивать не о чем, запрещаем.
  if (!origin || origin === 'null') { try { callback(false); } catch {} return; }

  const stored = getStoredPermission(origin, permission);
  if (stored !== undefined) { try { callback(stored); } catch {} return; }

  const key = origin + '|' + permission;
  const pending = pendingPermissionPrompts.get(key);
  if (pending) { pending.push(callback); return; }
  pendingPermissionPrompts.set(key, [callback]);

  let granted = false;
  try {
    const host = wc && wc.hostWebContents;
    const win = (host && BrowserWindow.fromWebContents(host))
      || (wc && BrowserWindow.fromWebContents(wc))
      || BrowserWindow.getAllWindows()[0]
      || null;
    let hostLabel = origin;
    try { hostLabel = new URL(origin).host || origin; } catch {}
    const isEn = get('lang') === 'en';
    const opts = {
      type: 'question',
      title: isEn ? 'Permission request' : 'Запрос доступа',
      message: isEn
        ? `${hostLabel} requests access: ${permissionLabel(permission)}`
        : `${hostLabel} запрашивает доступ: ${permissionLabel(permission)}`,
      detail: isEn
        ? 'The decision is remembered for this site. You can revoke it in Settings.'
        : 'Решение запомнится для этого сайта. Отозвать разрешение можно в Настройках.',
      buttons: isEn ? ['Allow', 'Block'] : ['Разрешить', 'Запретить'],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    };
    const res = win ? await dialog.showMessageBox(win, opts) : await dialog.showMessageBox(opts);
    granted = res.response === 0;
  } catch { granted = false; }

  setSitePermission(origin, permission, granted);
  const waiters = pendingPermissionPrompts.get(key) || [];
  pendingPermissionPrompts.delete(key);
  for (const cb of waiters) { try { cb(granted); } catch { /* ignore */ } }
}
function setSitePermission(origin, permission, granted) {
  const o = normalizeOrigin(origin);
  if (!o || !permission) return false;
  const sp = { ...(get('sitePermissions', {}) || {}) };
  sp[o] = { ...(sp[o] || {}), [permission]: !!granted };
  set('sitePermissions', sp);
  return true;
}

// Принудительный HTTPS для переходов по ссылкам (не только для набранного адреса).
// Локальные адреса не трогаем. Возвращает новый URL или null, если апгрейд не нужен.
function upgradeToHttps(raw) {
  try {
    const u = new URL(String(raw || ''));
    if (u.protocol !== 'http:') return null;
    // .onion обычно живёт по http и доступен только через Tor — не апгрейдим.
    if (onionMod.isOnionHost(u.hostname)) return null;
    // Посайтовое перекрытие щита (httpsUpgrade) поверх глобального forceHttps.
    const eff = filterMod.effectiveShield(
      { forceHttps: get('forceHttps') },
      get('shields') || {},
      'https://' + u.host
    );
    if (!eff.httpsUpgrade) return null;
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]' || h.endsWith('.local') || h.endsWith('.localhost')) return null;
    u.protocol = 'https:';
    return u.href;
  } catch {
    return null;
  }
}

// Горячие клавиши уровня браузера: их нужно перехватывать и в гостевой странице <webview>,
// иначе после клика по странице Ctrl+T/W/L/F/R уходят сайту (или дефолтному меню Electron).
function isShellShortcut(input) {
  if (!input || input.meta) return false;
  const key = String(input.key || '');
  const k = key.toLowerCase();
  const ctrl = !!input.control;
  const alt = !!input.alt;
  const shift = !!input.shift;
  if (ctrl && !alt) {
    if (['t', 'w', 'l', 'k', 'e', 'f', 'r', 'p', 'd', 'h', 'j', '0', '/', '?', '+', '-', '=', 'tab'].includes(k)) return true;
    if (shift && ['t', 'l', 'j', 'h', 's', 'b', 'f', 'n', 'r', 'p', 'a'].includes(k)) return true;
  }
  if (alt && !ctrl) {
    if (['arrowleft', 'arrowright', 'd', 'l'].includes(k)) return true;
  }
  if (!ctrl && !alt) {
    if (!shift && (key === 'F3' || key === 'F5' || key === 'F8' || key === 'F12')) return true;
    if (shift && key === 'F3') return true;
    if (shift && k === 'escape') return true; // диспетчер задач вкладок
  }
  return false;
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

function readExtensionManifest(extPath) {
  const out = { version: '', description: '', permissions: [], hostPermissions: [] };
  try {
    const m = JSON.parse(fs.readFileSync(path.join(extPath, 'manifest.json'), 'utf8'));
    out.version = String(m.version || '');
    out.description = String(m.description || '');
    const declared = Array.isArray(m.permissions) ? m.permissions.map(String) : [];
    const hosts = Array.isArray(m.host_permissions) ? m.host_permissions.map(String) : [];
    out.permissions = declared.filter((p) => !/:\/\//.test(p) && p !== '<all_urls>');
    out.hostPermissions = [...hosts, ...declared.filter((p) => /:\/\//.test(p) || p === '<all_urls>')];
  } catch { /* ignore */ }
  return out;
}

function extensionsList() {
  return (get('extensions') || []).map((e) => {
    const m = readExtensionManifest(e.path);
    return {
      id: e.id,
      name: e.name,
      path: e.path,
      active: !!e.active,
      enabled: e.enabled !== false,
      version: m.version,
      description: m.description,
      permissions: m.permissions,
      hostPermissions: m.hostPermissions,
    };
  });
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
  // Распаковка через scripts/crx.js: проверка путей и symlink-записей до записи
  // на диск (extract-zip уязвим и без upstream-фикса).
  try {
    await extractZip(crxBuf.slice(8 + header.headerLength), destDir);
    const walk = (dir) => {
      for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, f.name);
        if (f.isSymbolicLink()) throw new Error('symlink-in-crx');
        if (f.isDirectory()) walk(p);
      }
    };
    walk(destDir);
  } catch (err) {
    try { fs.rmSync(destDir, { recursive: true, force: true }); } catch { /* ignore */ }
    throw err;
  }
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
      if (ext.enabled === false) { ext.active = false; continue; }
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
    const ses = extensionsSession(e);
    if (id) { try { ses.removeExtension(id); } catch { /* not loaded */ } }
    const exts = (get('extensions') || []).filter((x) => !(x.path === extPath || x.id === id));
    set('extensions', exts);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'remove-error' };
  }
});

// Включение/выключение расширения на лету (без перезапуска).
ipcMain.handle('browser:extensions-toggle', async (e, { id, enabled }) => {
  try {
    const exts = get('extensions') || [];
    const ext = exts.find((x) => x.id === id);
    if (!ext) return { ok: false, error: 'not-found' };
    const ses = extensionsSession(e);
    if (enabled) {
      if (ext.path && fs.existsSync(ext.path)) await ses.loadExtension(ext.path);
      ext.enabled = true;
      ext.active = true;
    } else {
      try { ses.removeExtension(id); } catch { /* not loaded */ }
      ext.enabled = false;
      ext.active = false;
    }
    set('extensions', exts);
    return { ok: true, extensions: extensionsList() };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'toggle-error' };
  }
});

// Chrome Web Store: URL CRX-обновления по ID расширения.
function cwsCrxUrl(extensionId) {
  return `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=120&x=id-${extensionId}-update&ucrt=installed`;
}
// Источник обновления расширения: явный cwsId или каталог userData/extensions/<id>.
function cwsIdForExtension(ext) {
  if (!ext) return '';
  if (ext.cwsId && /^[a-p]{32}$/.test(ext.cwsId)) return ext.cwsId;
  const base = path.basename(String(ext.path || ''));
  return /^[a-p]{32}$/.test(base) ? base : '';
}

// Скачать из Chrome Web Store по ID (CRX → распаковка → загрузка)
ipcMain.handle('browser:extensions-download-cws', async (e, { extensionId }) => {
  try {
    if (!extensionId || !/^[a-p]{32}$/.test(extensionId)) return { ok: false, error: 'invalid-id' };
    const crxBuf = await fetchCrx(cwsCrxUrl(extensionId));
    const destDir = path.join(app.getPath('userData'), 'extensions', extensionId);
    fs.rmSync(destDir, { recursive: true, force: true });
    await extractCrx(crxBuf, destDir);
    const ses = extensionsSession(e);
    const loaded = await ses.loadExtension(destDir);
    let version = '';
    try { version = JSON.parse(fs.readFileSync(path.join(destDir, 'manifest.json'), 'utf8')).version || ''; } catch { /* ignore */ }
    const exts = get('extensions') || [];
    const existing = exts.find((x) => x.id === loaded.id || x.path === destDir);
    if (!existing) {
      exts.push({ id: loaded.id, name: loaded.name || extensionId, path: destDir, active: true, cwsId: extensionId, version });
      set('extensions', exts);
    }
    return { ok: true, added: loaded.name || extensionId, extensions: extensionsList() };
  } catch (err) {
    console.error('[MAIN] Ошибка скачивания расширения из Chrome Web Store:', err && err.message);
    return { ok: false, error: err && err.message ? err.message : 'download-error' };
  }
});

// --- Автообновление расширений из Chrome Web Store ---
let updatingExtensions = false;
async function updateAllExtensions() {
  if (updatingExtensions) return { ok: false, error: 'busy' };
  updatingExtensions = true;
  const summary = { ok: true, checked: 0, updated: [], upToDate: 0, skipped: 0, errors: [] };
  try {
    const exts = get('extensions') || [];
    for (const ext of exts) {
      const cwsId = cwsIdForExtension(ext);
      if (!cwsId) { summary.skipped++; continue; }
      summary.checked++;
      const tmpDir = ext.path + '.new';
      try {
        const crxBuf = await fetchCrx(cwsCrxUrl(cwsId));
        fs.rmSync(tmpDir, { recursive: true, force: true });
        await extractCrx(crxBuf, tmpDir);
        const newManifest = JSON.parse(fs.readFileSync(path.join(tmpDir, 'manifest.json'), 'utf8'));
        let curVersion = String(ext.version || '0');
        try { curVersion = JSON.parse(fs.readFileSync(path.join(ext.path, 'manifest.json'), 'utf8')).version || curVersion; } catch { /* ignore */ }
        if (versionCompare.compareVersions(newManifest.version, curVersion) <= 0) {
          summary.upToDate++;
          fs.rmSync(tmpDir, { recursive: true, force: true });
          continue;
        }
        // Заменяем на диске и перезагружаем во всех известных сессиях.
        for (const ses of [...knownSessions]) { try { ses.removeExtension(ext.id); } catch { /* not loaded */ } }
        fs.rmSync(ext.path, { recursive: true, force: true });
        fs.renameSync(tmpDir, ext.path);
        for (const ses of [...knownSessions]) {
          try { await ses.loadExtension(ext.path); } catch { /* ignore */ }
        }
        ext.cwsId = cwsId;
        ext.version = newManifest.version;
        ext.active = true;
        summary.updated.push({ name: ext.name || ext.id, from: curVersion, to: newManifest.version });
      } catch (err) {
        try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
        summary.errors.push({ name: ext.name || ext.id, error: err && err.message ? err.message : 'update-failed' });
      }
    }
    set('extensions', exts);
  } finally {
    updatingExtensions = false;
  }
  return summary;
}

ipcMain.handle('browser:extensions-update-all', async (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  return updateAllExtensions();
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
  // Рекламные сети (Google и крупные SSP/DSP)
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adservice.google.com',
  'googletagservices.com', 'amazon-adsystem.com', 'advertising.com', 'casalemedia.com',
  'contextweb.com', 'sharethrough.com', 'teads.tv', 'spotxchange.com', 'springserve.com',
  'tremorhub.com', 'smartadserver.com', 'adform.net', 'bidswitch.net', '33across.com',
  'gumgum.com', 'districtm.io', 'lijit.com', 'sovrn.com', 'triplelift.com', 'undertone.com',
  'yieldmo.com', 'media.net', 'serving-sys.com', 'flashtalking.com', 'mathtag.com', 'turn.com',
  // Нативные/видео-сети
  'taboola.com', 'outbrain.com', 'outbrainimg.com', 'adnxs.com', 'rubiconproject.com',
  'pubmatic.com', 'openx.net', 'yieldlab.net', 'criteo.com', 'criteo.net', 'adsrvr.org',
  'moatads.com', 'z.moatads.com',
  // RU-сети и площадки
  'yandex.ru/adfox', 'an.yandex.ru', 'adfox.ru', 'directadvert.ru', 'adriver.ru', 'begun.ru',
  'top-fwz1.mail.ru', 'ad.mail.ru',
];

const TRACKER_BLOCK_LIST = [
  // Веб-аналитика
  'google-analytics.com', 'googletagmanager.com', 'analytics.google.com', 'stats.g.doubleclick.net',
  'hotjar.com', 'static.hotjar.com', 'script.hotjar.com', 'clarity.ms', 'fullstory.com',
  'smartlook.com', 'logrocket.com', 'mouseflow.com', 'inspectlet.com', 'heapanalytics.com',
  'mixpanel.com', 'api.mixpanel.com', 'amplitude.com', 'api.amplitude.com',
  'cdn.segment.com', 'api.segment.io',
  'quantserve.com', 'scorecardresearch.com', 'comscore.com', 'newrelic.com', 'nr-data.net',
  // Соцсети/пиксели
  'facebook.com/tr', 'connect.facebook.net', 'pixel.facebook.com',
  'analytics.twitter.com', 'static.ads-twitter.com',
  'ads.linkedin.com', 'snap.licdn.com', 'bat.bing.com',
  // RU-метрики
  'mc.yandex.ru', 'metrika.yandex.ru', 'vk.com/rtrg', 'top.mail.ru', 'counter.yadro.ru',
  'stats.wp.com',
];

// ---------------------------------------------------------------------------
// Окна браузера
// ---------------------------------------------------------------------------
const windows = new Map(); // webContentsId -> { win, ses, tor }

// Создаёт новую вкладку в существующем окне браузера
function createTabFromLink(win, url) {
  if (!win || win.isDestroyed()) return false;
  url = upgradeToHttps(url) || url;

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

// OAuth-попап как настоящее отдельное окно (а не вкладка): провайдеры/GIS и
// сайты ждут именно popup-семантику (opener, закрытие после редиректа).
// Сессия та же, что у открывшей вкладки, — куки входа общие; preload только
// guest-preload.js (document-start shim), без привилегий оболочки.
function openAuthPopup(openerContents, url) {
  try {
    if (!openerContents || openerContents.isDestroyed()) return null;
    const hostWin = BrowserWindow.fromWebContents(openerContents) || BrowserWindow.getAllWindows()[0] || null;
    const openerUrl = (() => { try { return openerContents.getURL() || ''; } catch { return ''; } })();
    const openerSite = cookieSiteKey(openerUrl);
    const bounds = hostWin && !hostWin.isDestroyed() ? hostWin.getBounds() : null;
    const pop = new BrowserWindow({
      width: 520,
      height: 640,
      ...(bounds ? {
        x: bounds.x + Math.max(0, Math.floor((bounds.width - 520) / 2)),
        y: bounds.y + Math.max(0, Math.floor((bounds.height - 640) / 2)),
      } : {}),
      parent: hostWin || undefined,
      modal: false,
      title: get('lang') === 'en' ? 'Sign in' : 'Вход',
      autoHideMenuBar: true,
      webPreferences: {
        session: openerContents.session,
        // preload ставим всегда: auth-шим внутри гейтится по oauthCompat.
        preload: path.join(__dirname, 'guest-preload.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        spellcheck: false,
      },
    });
    let finished = false;
    const refreshOpener = () => {
      try {
        if (openerContents.isDestroyed()) return;
        if (!isAuthUrl(openerContents.getURL())) openerContents.reload();
      } catch { /* ignore */ }
    };
    const finish = () => {
      if (finished) return;
      finished = true;
      try { if (!pop.isDestroyed()) pop.close(); } catch { /* ignore */ }
      refreshOpener();
    };
    pop.webContents.on('did-navigate', (_e, navUrl) => {
      try {
        if (!navUrl || isAuthUrl(navUrl)) return;
        // Вернулись на сайт приложения (тот же eTLD+1) — OAuth завершён:
        // закрываем попап и обновляем открывшую вкладку.
        if (openerSite && cookieSiteKey(navUrl) === openerSite) setTimeout(finish, 350);
      } catch { /* ignore */ }
    });
    pop.webContents.setWindowOpenHandler(({ url: nestedUrl }) => {
      try {
        if (nestedUrl && /^https?:\/\//i.test(nestedUrl)) {
          if (isAuthUrl(nestedUrl)) setTimeout(() => { try { pop.webContents.loadURL(nestedUrl); } catch { /* ignore */ } }, 0);
          else openAuthPopup(openerContents, nestedUrl);
        }
      } catch { /* ignore */ }
      return { action: 'deny' };
    });
    pop.on('closed', refreshOpener);
    pop.loadURL(url).catch(() => {});
    return pop;
  } catch (e2) {
    console.error('[MAIN] Ошибка OAuth-попапа:', e2 && e2.message);
    return null;
  }
}

function createWindow(options = {}) {
  const { url, tor = false, incognito = false } = options;

  // Инкогнито — эфемерная сессия: без диска, без cookies, без истории.
  // Обычные окна и вкладки используют одну общую сессию (как в настоящем браузере).
  const partition = incognito
    ? 'mix-incognito-' + Date.now() + Math.random()
    : profiles.partitionFor(ACTIVE_PROFILE.id);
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
    autoHideMenuBar: true,
    icon: path.join(__dirname, IS_WINDOWS ? 'assets/icon.ico' : 'assets/icon.png'),
    // Без нативной строки заголовка: на Windows системные кнопки рисуются
    // overlay-слоем справа, а вкладки начинаются с самого верха.
    titleBarStyle: IS_WINDOWS ? 'hidden' : (IS_MAC ? 'hidden' : 'default'),
    ...(IS_WINDOWS ? {
      titleBarOverlay: { color: '#060e1a', symbolColor: '#eef1f6', height: 36 },
    } : {}),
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
    url = upgradeToHttps(url) || url;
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
    recordCrash('renderer', details);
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

// ---------------------------------------------------------------------------
// WebContentsView-вкладки (экспериментальная фаза 1, флаг useWebContentsView).
const { registerWcvIpc } = require('./scripts/wcv-tabs');
registerWcvIpc({
  ipcMain, BrowserWindow, session, WebContentsView,
  isTrustedShellSender,
  configureSession: (ses) => configureSession(ses),
  getPartition: () => profiles.partitionFor(ACTIVE_PROFILE.id),
  // Document-start shim для гостя (window.chrome/userAgentData): без него
  // Google и др. провайдеры режут вход в WCV-вкладках. Auth-шим внутри
  // preload гейтится по oauthCompat, поэтому подключаем всегда.
  guestPreload: () => path.join(__dirname, 'guest-preload.js'),
});

// --- Щит: движок фильтров (EasyList/EasyPrivacy) и посайтовые счётчики ---
// Списки: бандл assets/filter-lists, либо обновлённые копии в userData/filter-lists.
let filterEngine = null;
function filterListsDir() {
  try {
    const userDir = path.join(app.getPath('userData'), 'filter-lists');
    if (fs.existsSync(path.join(userDir, 'easylist.txt'))) return userDir;
  } catch { /* ignore */ }
  return path.join(__dirname, 'assets', 'filter-lists');
}
function loadFilterEngine(force) {
  if (filterEngine && !force) return filterEngine;
  const dir = filterListsDir();
  const read = (f) => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch { return ''; } };
  const adList = read('easylist.txt');
  const trackerList = read('easyprivacy.txt');
  const userFilters = filterMod.normalizeUserFilters(get('userFilters') || '');
  const adMatcher = filterMod.compile([adList, userFilters]);
  const trackerMatcher = filterMod.compile([trackerList]);
  filterEngine = { adMatcher, trackerMatcher, dir, loadedAt: Date.now() };
  console.log('[SHIELDS] Списки загружены из', dir, '| ad-правил:', adMatcher.stats.hostRules, '| tracker-правил:', trackerMatcher.stats.hostRules);
  return filterEngine;
}

// Счётчики заблокированного по webContentsId вкладки: {ads, trackers, cookies, scripts, byHost}.
const blockedCounts = new Map();
const MAX_HOSTS_PER_TAB = 100;
function bumpCount(wcId, kind, rawUrl) {
  if (wcId === undefined || wcId === null) return;
  let c = blockedCounts.get(wcId);
  if (!c) { c = { ads: 0, trackers: 0, cookies: 0, scripts: 0, byHost: {} }; blockedCounts.set(wcId, c); }
  c[kind] = (c[kind] || 0) + 1;
  recordBlocked(kind, rawUrl);
  // Детализация по доменам для панели щита (Brave-стиль), с капом.
  try {
    const host = new URL(String(rawUrl || '')).hostname.toLowerCase();
    if (host) {
      const hosts = Object.keys(c.byHost);
      if (c.byHost[host] !== undefined || hosts.length < MAX_HOSTS_PER_TAB) c.byHost[host] = (c.byHost[host] || 0) + 1;
    }
  } catch { /* ignore */ }
}
function resetCount(wcId) { blockedCounts.delete(wcId); }
function getCounts(wcId) { return blockedCounts.get(wcId) || { ads: 0, trackers: 0, cookies: 0, scripts: 0, byHost: {} }; }

function originOf(rawUrl) {
  try {
    const u = new URL(String(rawUrl));
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.origin;
  } catch { return ''; }
}
// Посайтовый щит: origin верхней страницы (или самого запроса как fallback).
function shieldForRequest(details) {
  // Для навигации верхнего уровня «верхняя страница» — это новый URL,
  // а не старый getURL() вкладки.
  const top = (details && details.resourceType === 'mainFrame' && details.url)
    || topUrlFor(details) || (details && details.url) || '';
  const origin = originOf(top);
  const globalCfg = {
    adBlockEnabled: get('adBlockEnabled'),
    trackerBlockEnabled: get('trackerBlockEnabled'),
    noCookies: get('noCookies'),
    blockThirdPartyCookies: get('blockThirdPartyCookies'),
    forceHttps: get('forceHttps'),
    blockScripts: get('blockScripts'),
    aggressiveMode: get('aggressiveMode'),
  };
  return { origin, eff: filterMod.effectiveShield(globalCfg, get('shields') || {}, origin) };
}

// Последнее применённое состояние фильтра на сессию: чтобы смена настроек
// (adBlock/trackerBlock) применялась сразу, а не после перезапуска.
const configuredFilterState = new WeakMap();

function setupWebRequestFilter(ses) {
  const blockList = [
    ...(get('adBlockEnabled') ? AD_BLOCK_LIST : []),
    ...(get('trackerBlockEnabled') ? TRACKER_BLOCK_LIST : []),
  ];
  const stripEnabled = get('stripTrackingParams') !== false;
  const signature = blockList.join('|') + '#strip:' + stripEnabled;
  if (configuredFilterState.get(ses) === signature) return;
  configuredFilterState.set(ses, signature);

  const matchesBlock = createBlockMatcher(blockList);
  ses.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, callback) => {
    // Движок читаем на каждый запрос (внутри — кэш): обновление списков или
    // пользовательских фильтров применяется без пересоздания слушателя.
    const engine = loadFilterEngine();
    try {
      // Новая навигация верхнего уровня = новая страница: счётчики щита с нуля.
      if (details.resourceType === 'mainFrame' && details.webContentsId !== undefined) resetCount(details.webContentsId);
      // Чистый вход: запросы страниц входа и их сабресурсов не блокируем и
      // не переписываем — иначе OAuth-редиректы ломаются.
      if (isAuthUrl(details.url) || isAuthUrl(topUrlFor(details))) return callback({});
      const { eff } = shieldForRequest(details);
      const wcId = details.webContentsId;
      // Тумблер скриптов (посайтово): блокируем загрузку скриптов как Brave Shield.
      if (!eff.scripts && details.resourceType === 'script') { bumpCount(wcId, 'scripts', details.url); return callback({ cancel: true }); }
      const isAd = eff.adBlock && (matchesBlock(details.url) || filterMod.matches(engine.adMatcher, details.url));
      if (isAd) { bumpCount(wcId, 'ads', details.url); return callback({ cancel: true }); }
      if (eff.trackerBlock && filterMod.matches(engine.trackerMatcher, details.url)) { bumpCount(wcId, 'trackers', details.url); return callback({ cancel: true }); }
      // Агрессивный режим: режем сторонние ping/beacon и CSP-репорты (слежка
      // «мимо» обычной блокировки) и чистим рекламные метки во ВСЕХ запросах.
      if (eff.aggressive) {
        if ((details.resourceType === 'ping' || details.resourceType === 'cspReport')
          && /^https?:/i.test(details.url || '') && isThirdParty(topUrlFor(details), details.url)) {
          bumpCount(wcId, 'trackers', details.url);
          return callback({ cancel: true });
        }
        if (/^https?:/i.test(details.url || '') && String(details.method || 'GET').toUpperCase() === 'GET') {
          const cleanedAgg = stripTrackingParams(details.url);
          if (cleanedAgg !== details.url) return callback({ redirectURL: cleanedAgg });
        }
      }
      if (stripEnabled && details.resourceType === 'mainFrame' && String(details.method || 'GET').toUpperCase() === 'GET') {
        const cleaned = stripTrackingParams(details.url);
        if (cleaned !== details.url) return callback({ redirectURL: cleaned });
      }
    } catch { /* ignore */ }
    callback({});
  });
}

// --- Единая настройка сессии: блокировки, Tor, приватность, загрузки ---
const configuredSessions = new WeakSet();
const knownSessions = new Set();

// Эффективная конфигурация прокси из store (с миграцией legacy torEnabled/torProxy).
function getProxyConfig() {
  return proxyConfigMod.resolveEffectiveProxy({
    proxyMode: get('proxyMode', null),
    torEnabled: get('torEnabled'),
    torProxy: get('torProxy'),
    proxyProtocol: get('proxyProtocol'),
    proxyHost: get('proxyHost'),
    proxyPort: get('proxyPort'),
    proxyBypass: get('proxyBypass'),
    proxyUser: get('proxyUser'),
  });
}

function torProxyEnv() {
  const cfg = getProxyConfig();
  return cfg.mode === 'tor' ? String(cfg.torProxy || '') : '';
}

// Изолированные партиции вкладок с собственным прокси: у Tor-партиции всегда
// Tor-прокси, у proxy-партиции — пользовательский прокси из настроек,
// независимо от глобального режима.
const TOR_TAB_PARTITION = proxyConfigMod.TAB_TOR_PARTITION;
const CUSTOM_PROXY_TAB_PARTITION = proxyConfigMod.TAB_CUSTOM_PARTITION;
function applyProxy(ses) {
  if (!ses) return;
  try {
    const isTorTab = ses === session.fromPartition(TOR_TAB_PARTITION);
    const isProxyTab = ses === session.fromPartition(CUSTOM_PROXY_TAB_PARTITION);
    const cfg = getProxyConfig();
    const arg = isTorTab
      ? proxyConfigMod.buildTorProxy(String(cfg.torProxy || get('torProxy') || ''), cfg.bypass)
      : isProxyTab
        ? proxyConfigMod.buildElectronProxy({ ...cfg, mode: 'custom' })
        : proxyConfigMod.buildElectronProxy(cfg);
    ses.setProxy(arg).catch(() => {});
  } catch { /* ignore */ }
}

// Авторизация на прокси (HTTP 407): отвечаем только сохранёнными кредами
// пользовательского прокси; остальное — поведение Electron по умолчанию (cancel).
app.on('login', (event, webContents, details, authInfo, callback) => {
  try {
    if (!authInfo || !authInfo.isProxy) return;
    const cfg = getProxyConfig();
    // Прокси-вкладка авторизуется теми же кредами, что и глобальный custom-прокси.
    const proxyTabSession = webContents && webContents.session;
    const isProxyTab = !!proxyTabSession && proxyTabSession === session.fromPartition(proxyConfigMod.TAB_CUSTOM_PARTITION);
    if (cfg.mode !== 'custom' && !isProxyTab) return;
    const pass = unprotectSecret(get('proxyPassword', null));
    if (!cfg.username && !pass) return;
    event.preventDefault();
    callback(cfg.username || '', pass || '');
  } catch { /* ignore — default cancel */ }
});

// Верхнеуровневый URL запроса (для решения «сторонний ли это запрос»).
function topUrlFor(details) {
  try {
    const wc = details && details.webContentsId ? webContents.fromId(details.webContentsId) : null;
    return wc && !wc.isDestroyed() ? wc.getURL() : '';
  } catch { return ''; }
}

function installPrivacyHeaders(ses) {
  try {
    ses.webRequest.onBeforeSendHeaders((details, callback) => {
      const headers = { ...(details.requestHeaders || {}) };
      // Чистый вход: на auth-хостах и на страницах, открытых из auth, куки,
      // Referrer и DNT не трогаем (OAuth живёт на кросс-сайтовых редиректах).
      // sec-ch-ua ниже всё равно приводится к UA сессии — это нужно для согласованности.
      const cleanAuth = isAuthUrl(details.url) || isAuthUrl(topUrlFor(details));
      // Режим кук: посайтово (allow | block3p | blockall), Brave-стиль.
      const cookieMode = cleanAuth ? 'allow' : shieldForRequest(details).eff.cookieMode;
      const thirdPartyReq = /^https?:/i.test(details.url || '') && isThirdParty(topUrlFor(details), details.url);
      if ((cookieMode === 'blockall') || (cookieMode === 'block3p' && thirdPartyReq)) {
        for (const key of Object.keys(headers)) {
          if (key.toLowerCase() === 'cookie') delete headers[key];
        }
      }
      // Клиентские подсказки должны соответствовать подменённому UA.
      if (get('spoofUserAgent') !== false) {
        for (const key of Object.keys(headers)) {
          if (/^sec-ch-ua(-full-version(-list)?)?$/i.test(key)) delete headers[key];
        }
        Object.assign(headers, chromeClientHints());
      }
      if (!cleanAuth && get('dnt')) {
        headers['DNT'] = '1';
        headers['Sec-GPC'] = '1';
      }
      const refPolicy = normalizeReferrerPolicy(get('referrerPolicy'));
      if (!cleanAuth && refPolicy !== 'default') {
        for (const key of Object.keys(headers)) {
          if (key.toLowerCase() === 'referer') {
            const next = applyReferrerPolicy(headers[key], topUrlFor(details), details.url, refPolicy);
            if (next === null) delete headers[key];
            else headers[key] = next;
          }
        }
      }
      callback({ requestHeaders: headers });
    });
    ses.webRequest.onHeadersReceived((details, callback) => {
      const headers = { ...(details.responseHeaders || {}) };
      const cleanAuthResp = isAuthUrl(details.url) || isAuthUrl(topUrlFor(details));
      const cookieMode = cleanAuthResp ? 'allow' : shieldForRequest(details).eff.cookieMode;
      const thirdPartyResp = /^https?:/i.test(details.url || '') && isThirdParty(topUrlFor(details), details.url);
      if ((cookieMode === 'blockall') || (cookieMode === 'block3p' && thirdPartyResp)) {
        let stripped = 0;
        for (const key of Object.keys(headers)) {
          if (key.toLowerCase() === 'set-cookie') { delete headers[key]; stripped++; }
        }
        if (stripped) bumpCount(details.webContentsId, 'cookies', details.url);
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
      // Папка загрузок: спросить у пользователя или взять из настроек.
      try {
        const dir = String(get('downloadDir') || '').trim() || app.getPath('downloads');
        if (get('askDownloadPath')) {
          const target = dialog.showSaveDialogSync(BrowserWindow.getAllWindows()[0], {
            defaultPath: path.join(dir, item.getFilename()),
          });
          if (!target) { item.cancel(); return; }
          item.setSavePath(target);
        } else if (String(get('downloadDir') || '').trim()) {
          fs.mkdirSync(dir, { recursive: true });
          item.setSavePath(path.join(dir, item.getFilename()));
        }
      } catch (e2) { console.error('[MAIN] Ошибка папки загрузок:', e2 && e2.message); }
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

// Современный UA для сайтов, которые блокируют старый Chromium (можно отключить).
function applyUserAgent(ses) {
  if (!ses) return;
  try {
    const value = get('spoofUserAgent') !== false ? buildUserAgent(process.platform) : app.userAgentFallback;
    if (value) ses.setUserAgent(value);
  } catch (e2) { /* ignore */ }
}

function configureSession(ses) {
  if (!ses) return;
  if (!configuredSessions.has(ses)) {
    configuredSessions.add(ses);
    knownSessions.add(ses);
    installPrivacyHeaders(ses);
    attachDownloadHandler(ses);
  }
  // Фильтр переприменяется при смене настроек блокировки (idempotent по сигнатуре).
  setupWebRequestFilter(ses);
  applyUserAgent(ses);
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

  app.on('child-process-gone', (event, details) => {
    recordCrash(details && details.type ? details.type : 'child', details);
  });

  app.whenReady().then(() => {
    try {
      crashReporter.start({
        productName: 'MIX Browser',
        companyName: 'MIX Team',
        submitURL: 'https://invalid.local/crash',
        uploadToServer: false,
        compress: true,
        extra: { version: app.getVersion() },
      });
    } catch (e2) { /* ignore */ }
    // Убираем дефолтное меню Electron (File/Edit/View/Window/Help).
    // На macOS системное меню приложения нужно оставить.
    if (!IS_MAC) {
      try { Menu.setApplicationMenu(null); } catch (e2) { console.error('[MAIN] Ошибка удаления меню:', e2 && e2.message); }
    }
    // Расширения — загрузка из userData (defaultSession)
    loadExtensionsForSession(session.defaultSession).catch(() => {});
    // Ad/tracker blocking, Tor, приватность и загрузки — на всех сессиях.
    try { configureSession(session.defaultSession); } catch (e2) {}
    // Фоновая синхронизация: таймер по сохранённым настройкам (первый прогон — после старта окна).
    try { restartAutoSync(); } catch (e2) { /* ignore */ }
    // Автопроверка обновлений расширений из Chrome Web Store (если включена).
    setTimeout(() => {
      try { if (get('extensionsAutoUpdate') !== false) updateAllExtensions().catch(() => {}); } catch { /* ignore */ }
    }, 45000);
    // Защита webview / webContents (гостевые страницы).
    try {
      app.on('web-contents-created', (event, contents) => {
        try { configureSession(contents.session); } catch (e2) {}
        // Счётчики щита живут по webContentsId: освобождаем при уничтожении вкладки.
        try { contents.once('destroyed', () => { try { blockedCounts.delete(contents.id); } catch (e2) { /* ignore */ } }); } catch (e2) {}
        // HTTPS-апгрейд для переходов по http-ссылкам (не только для адресной строки).
        try {
          contents.on('will-navigate', (event, targetUrl) => {
            // .onion из обычной вкладки не откроется (нет Tor-DNS): уводим
            // ссылку в Tor-вкладку через оболочку.
            try {
              if (onionMod.isOnionUrl(targetUrl) && contents.session !== session.fromPartition(TOR_TAB_PARTITION)) {
                event.preventDefault();
                const host = contents.hostWebContents || contents;
                try { host.send('open-tor-tab', targetUrl); } catch { /* ignore */ }
                return;
              }
            } catch { /* ignore */ }
            const https = upgradeToHttps(targetUrl);
            if (https) {
              event.preventDefault();
              contents.loadURL(https).catch(() => {});
            }
          });
        } catch (e2) {}
        // Проброс браузерных горячих клавиш из гостевой страницы в оболочку.
        try {
          if (contents.getType() === 'webview') {
            contents.on('before-input-event', (event, input) => {
              try {
                if (!input || input.type !== 'keyDown' || !isShellShortcut(input)) return;
                event.preventDefault();
                const host = contents.hostWebContents;
                if (host && !host.isDestroyed()) {
                  host.send('shell-shortcut', {
                    key: input.key,
                    code: input.code || '',
                    ctrl: !!input.control,
                    alt: !!input.alt,
                    shift: !!input.shift,
                    meta: !!input.meta,
                  });
                }
              } catch { /* ignore */ }
            });
          }
        } catch (e2) {}
        try {
          contents.setWindowOpenHandler(({ url }) => {
            if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
              // OAuth-вход — настоящим попапом в отдельном окне, иначе логин
              // «Sign in with …» не замыкается на открывшую страницу.
              let openerIsAuth = false;
              try { openerIsAuth = isAuthUrl(contents.getURL()); } catch { /* ignore */ }
              if (isAuthUrl(url) || openerIsAuth) openAuthPopup(contents, url);
              else createTabFromLink(BrowserWindow.fromWebContents(contents) || BrowserWindow.getAllWindows()[0], url);
            }
            return { action: 'deny' };
          });
        } catch (e2) {}
        try {
          // Модель разрешений per-site: сохранённое решение, иначе диалог Allow/Deny.
          // fullscreen разрешён всегда; решение запоминается и отзывается в Настройках.
          contents.session.setPermissionRequestHandler((wc, permission, callback, details) => {
            requestSitePermission(wc, permission, details, callback).catch(() => {
              try { callback(false); } catch { /* ignore */ }
            });
          });
          contents.session.setPermissionCheckHandler((wc, permission, requestingOrigin) => isPermissionGranted(requestingOrigin, permission));
        } catch (e2) {}
        // Webview: запрещаем опасные атрибуты.
        contents.on('will-attach-webview', (e, webPreferences, params) => {
          try {
            // Document-start shim для гостя (наш sandbox-preload без
            // привилегированных API): window.chrome + бренд Google Chrome в
            // userAgentData, согласованно с UA сессии. Подключаем всегда:
            // auth-шим внутри гейтится по oauthCompat.
            webPreferences.preload = path.join(__dirname, 'guest-preload.js');
          } catch (e2) { /* ignore */ }
          webPreferences.nodeIntegration = false;
          webPreferences.contextIsolation = true;
          webPreferences.sandbox = true;
          // preload исполняется и во вложенных фреймах (document-start шим не
          // обходится через same-origin iframe). Node странице по-прежнему не
          // достаётся: nodeIntegration=false, sandbox+contextIsolation.
          webPreferences.nodeIntegrationInSubFrames = true;
          webPreferences.webSecurity = true;
          webPreferences.allowRunningInsecureContent = false;
          webPreferences.javascript = true;
          // allowpopups не форсим в false: попапы модерирует
          // setWindowOpenHandler выше (OAuth — в отдельное окно, прочее — вкладка).
          if (params) { delete params.preload; }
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

  // Очистка данных при выходе (Настройки → Приватность → Очищать при выходе).
  // Асинхронная очистка с задержкой выхода: preventDefault → очистить → app.quit().
  let clearOnExitDone = false;
  app.on('before-quit', (event) => {
    if (clearOnExitDone || !get('clearOnExit')) return;
    const categories = clearOnExitMod.normalizeClearOnExit(get('clearOnExitCategories', null));
    if (!clearOnExitMod.hasAnySelection(categories)) return;
    event.preventDefault();
    clearOnExitDone = true;
    (async () => {
      try {
        const sessions = [...new Set([session.defaultSession, ...knownSessions])];
        const res = await clearOnExitMod.performClearOnExit({
          categories,
          sessions,
          defaultSession: session.defaultSession,
          clearHistory: () => browserHistory.clear(),
          clearSearchHistory: () => searchHistory.clear(),
          clearSession: () => sessionManager.clearSession(),
        });
        console.log('[MAIN] Данные очищены при выходе:', res.cleared.join(', ') || 'ничего');
      } finally {
        app.quit();
      }
    })();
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
ipcMain.handle('browser:get-config', () => {
  const proxyCfg = getProxyConfig();
  return {
  firstRun: get('firstRun'),
  torEnabled: proxyCfg.mode === 'tor',
  torProxy: proxyCfg.torProxy,
  proxy: proxyConfigMod.maskProxyForRenderer(proxyCfg, !!get('proxyPassword', null)),
  adBlockEnabled: get('adBlockEnabled'),
  trackerBlockEnabled: get('trackerBlockEnabled'),
  stripTrackingParams: get('stripTrackingParams'),
  spoofUserAgent: get('spoofUserAgent'),
  oauthCompat: get('oauthCompat'),
  fingerprintProtection: fpPolicy.normalizeMode(get('fingerprintProtection')),
  httpsInterstitial: get('httpsInterstitial'),
  chromeMajor: CHROME_MAJOR,
  forceHttps: get('forceHttps'),
  homepage: getHomepageUrl(),
  startPageUrl: getStartPageUrl(),
  searchEnabled: get('searchEnabled'),
  searchSuggest: get('searchSuggest'),
  translateEndpoint: get('translateEndpoint'),
  translateApiKey: get('translateApiKey'),
  translateTarget: get('translateTarget'),
  translatePublicFallback: get('translatePublicFallback') !== false,
  aiEndpoint: get('aiEndpoint'),
  aiApiKey: get('aiApiKey'),
  aiModel: get('aiModel'),
  searchSafeSearch: get('searchSafeSearch'),
  searchRegion: get('searchRegion'),
  searchServerUrl: get('searchServerUrl'),
  searchEngines: searchEnginesMod.normalizeCustom(get('searchEngines')),
  defaultSearchEngine: searchEnginesMod.resolveEngine(get('searchEngines'), get('defaultSearchEngine')).id,
  tabDensity: get('tabDensity'),
  tabSound: get('tabSound'),
  zenMode: get('zenMode'),
  dnsOverHttps: get('dnsOverHttps'),
  restoreSession: get('restoreSession'),
  memorySaver: get('memorySaver'),
  memoryLimitMB: Number(get('memoryLimitMB')) || 0,
  memoryAggressive: get('memoryAggressive') === true,
  showBookmarksBar: get('showBookmarksBar'),
  dockPanels: get('dockPanels'),
  showSidebar: get('showSidebar') !== false,
  forgetOnLeave: get('forgetOnLeave') === true,
  forgetSites: forgetMod.normalizeSites(get('forgetSites')),
  newTabMode: get('newTabMode'),
  // Аварийный откат на старый <webview> доступен только через --legacy-webview.
  legacyWebview: process.argv.includes('--legacy-webview'),
  syncDir: get('syncDir'),
  crashReportUrl: get('crashReportUrl'),
  webdavUrl: get('webdavUrl'),
  webdavUser: get('webdavUser'),
  hasWebdavPassword: !!get('webdavPassword', null),
  hasSyncPassphrase: !!get('syncPassphrase', null),
  autoSyncEnabled: get('autoSyncEnabled') === true,
  autoSyncIntervalMin: Number(get('autoSyncIntervalMin')) || 15,
  theme: get('theme'),
  lang: get('lang'),
  verticalTabs: get('verticalTabs'),
  noCookies: get('noCookies'),
  blockThirdPartyCookies: get('blockThirdPartyCookies'),
  dnt: get('dnt'),
  privacyProfile: normalizePrivacyProfile(get('privacyProfile')),
  referrerPolicy: normalizeReferrerPolicy(get('referrerPolicy')),
  anonymizeIP: get('anonymizeIP'),
  clearOnExit: get('clearOnExit'),
  clearOnExitCategories: clearOnExitMod.normalizeClearOnExit(get('clearOnExitCategories', null)),
  downloadDir: get('downloadDir'),
  askDownloadPath: get('askDownloadPath'),
  domain: get('domain'),
  extensions: get('extensions'),
  extensionsAutoUpdate: get('extensionsAutoUpdate') !== false,
  passwordAutofill: get('passwordAutofill') !== false,
  platform: process.platform,
  profilePartition: profiles.partitionFor(ACTIVE_PROFILE.id),
  containers: get('containers') || [],
  namedSessions: get('namedSessions') || [],
  shields: get('shields') || {},
  blockScripts: get('blockScripts') === true,
  aggressiveMode: get('aggressiveMode') === true,
  userFilters: get('userFilters') || '',
  profile: { id: ACTIVE_PROFILE.id, name: ACTIVE_PROFILE.name, color: ACTIVE_PROFILE.color },
  };
});

ipcMain.handle('browser:set-config', (e, config) => {
  if (config.torProxy !== undefined) {
    const parsedTor = proxyConfigMod.parseHostPort(config.torProxy);
    if (parsedTor) set('torProxy', parsedTor.host + ':' + parsedTor.port);
  }
  if (config.proxy && typeof config.proxy === 'object') {
    const p = config.proxy;
    const norm = proxyConfigMod.normalizeProxy({
      mode: p.mode,
      protocol: p.protocol,
      host: p.host,
      port: p.port,
      bypass: p.bypass,
      username: p.username,
      torProxy: get('torProxy'),
      torEnabled: getProxyConfig().mode === 'tor',
    });
    set('proxyMode', norm.mode);
    set('proxyProtocol', norm.protocol);
    set('proxyHost', norm.host);
    set('proxyPort', norm.port);
    set('proxyBypass', norm.bypass);
    set('proxyUser', norm.username);
    set('torEnabled', norm.mode === 'tor');
    if (p.passwordClear) set('proxyPassword', null);
    else if (typeof p.password === 'string' && p.password.length) set('proxyPassword', protectSecret(p.password));
  } else if (config.torEnabled !== undefined) {
    // Legacy-тоггл с тулбара: on → tor; off → custom, если задан хост, иначе direct.
    const prevMode = getProxyConfig().mode;
    const on = !!config.torEnabled;
    set('torEnabled', on);
    if (on) set('proxyMode', 'tor');
    else if (prevMode === 'tor') set('proxyMode', get('proxyHost') ? 'custom' : 'direct');
  }
  if (config.adBlockEnabled !== undefined) set('adBlockEnabled', !!config.adBlockEnabled);
  if (config.trackerBlockEnabled !== undefined) set('trackerBlockEnabled', !!config.trackerBlockEnabled);
  if (config.stripTrackingParams !== undefined) set('stripTrackingParams', !!config.stripTrackingParams);
  if (config.spoofUserAgent !== undefined) set('spoofUserAgent', !!config.spoofUserAgent);
  if (config.httpsInterstitial !== undefined) set('httpsInterstitial', !!config.httpsInterstitial);
  if (config.oauthCompat !== undefined) set('oauthCompat', !!config.oauthCompat);
  if (config.fingerprintProtection !== undefined) set('fingerprintProtection', fpPolicy.normalizeMode(config.fingerprintProtection));
  if (config.containers !== undefined) set('containers', containersMod.normalizeContainers(config.containers));
  if (config.namedSessions !== undefined) set('namedSessions', namedSessionsMod.normalizeNamedSessions(config.namedSessions));
  if (config.shields !== undefined) set('shields', filterMod.normalizeShields(config.shields));
  if (config.blockScripts !== undefined) set('blockScripts', !!config.blockScripts);
  if (config.aggressiveMode !== undefined) set('aggressiveMode', !!config.aggressiveMode);
  if (config.extensionsAutoUpdate !== undefined) set('extensionsAutoUpdate', !!config.extensionsAutoUpdate);
  if (config.passwordAutofill !== undefined) set('passwordAutofill', !!config.passwordAutofill);
  if (config.userFilters !== undefined) {
    set('userFilters', filterMod.normalizeUserFilters(config.userFilters));
    filterEngine = null; // пересобрать движок с новыми правилами
  }
  if (config.forceHttps !== undefined) set('forceHttps', !!config.forceHttps);
  if (config.homepage !== undefined) set('homepage', config.homepage);
  if (config.searchEnabled !== undefined) set('searchEnabled', !!config.searchEnabled);
  if (config.searchSuggest !== undefined) set('searchSuggest', !!config.searchSuggest);
  if (config.translateEndpoint !== undefined) set('translateEndpoint', String(config.translateEndpoint || '').trim());
  if (config.translateApiKey !== undefined) set('translateApiKey', String(config.translateApiKey || ''));
  if (config.translateTarget !== undefined) set('translateTarget', String(config.translateTarget || 'ru').slice(0, 8));
  if (config.translatePublicFallback !== undefined) set('translatePublicFallback', !!config.translatePublicFallback);
  if (config.aiEndpoint !== undefined) set('aiEndpoint', String(config.aiEndpoint || '').trim());
  if (config.aiApiKey !== undefined) set('aiApiKey', String(config.aiApiKey || ''));
  if (config.aiModel !== undefined) set('aiModel', String(config.aiModel || 'gpt-4o-mini').trim());
  if (config.searchSafeSearch !== undefined) set('searchSafeSearch', config.searchSafeSearch);
  if (config.searchRegion !== undefined) set('searchRegion', config.searchRegion);
  if (config.searchServerUrl !== undefined) set('searchServerUrl', config.searchServerUrl);
  if (config.searchEngines !== undefined) set('searchEngines', searchEnginesMod.normalizeCustom(config.searchEngines));
  if (config.defaultSearchEngine !== undefined) {
    const engines = searchEnginesMod.normalizeCustom(get('searchEngines'));
    set('defaultSearchEngine', searchEnginesMod.resolveEngine(engines, String(config.defaultSearchEngine || '')).id);
  }
  if (config.tabDensity !== undefined) set('tabDensity', config.tabDensity);
  if (config.tabSound !== undefined) set('tabSound', config.tabSound);
  if (config.zenMode !== undefined) set('zenMode', !!config.zenMode);
  if (config.dnsOverHttps !== undefined) { set('dnsOverHttps', config.dnsOverHttps); applyDnsOverHttps(); }
  if (config.firstRun !== undefined) set('firstRun', !!config.firstRun);
  if (config.restoreSession !== undefined) set('restoreSession', !!config.restoreSession);
  if (config.memorySaver !== undefined) set('memorySaver', !!config.memorySaver);
  if (config.memoryLimitMB !== undefined) set('memoryLimitMB', Math.min(65536, Math.max(0, parseInt(config.memoryLimitMB, 10) || 0)));
  if (config.memoryAggressive !== undefined) set('memoryAggressive', !!config.memoryAggressive);
  if (config.showBookmarksBar !== undefined) set('showBookmarksBar', !!config.showBookmarksBar);
  if (config.dockPanels !== undefined) set('dockPanels', !!config.dockPanels);
  if (config.showSidebar !== undefined) set('showSidebar', !!config.showSidebar);
  if (config.forgetOnLeave !== undefined) set('forgetOnLeave', !!config.forgetOnLeave);
  if (config.forgetSites !== undefined) set('forgetSites', forgetMod.normalizeSites(config.forgetSites));
  if (config.newTabMode !== undefined) set('newTabMode', config.newTabMode === 'home' ? 'home' : 'start');

  if (config.syncDir !== undefined) set('syncDir', String(config.syncDir || '').trim());
  if (config.crashReportUrl !== undefined) set('crashReportUrl', String(config.crashReportUrl || '').trim());
  if (config.webdavUrl !== undefined) set('webdavUrl', String(config.webdavUrl || '').trim());
  if (config.webdavUser !== undefined) set('webdavUser', String(config.webdavUser || ''));
  if (config.webdavPassword !== undefined && String(config.webdavPassword).length) set('webdavPassword', protectSecret(config.webdavPassword));
  if (config.webdavPasswordClear) set('webdavPassword', null);
  if (config.autoSyncEnabled !== undefined) set('autoSyncEnabled', !!config.autoSyncEnabled);
  if (config.autoSyncIntervalMin !== undefined) {
    set('autoSyncIntervalMin', Math.min(1440, Math.max(5, parseInt(config.autoSyncIntervalMin, 10) || 15)));
  }
  if (config.syncPassphrase !== undefined && String(config.syncPassphrase).length) set('syncPassphrase', protectSecret(config.syncPassphrase));
  if (config.syncPassphraseClear) set('syncPassphrase', null);
  if (config.autoSyncEnabled !== undefined || config.autoSyncIntervalMin !== undefined) {
    try { restartAutoSync(); } catch { /* ignore */ }
  }
  if (config.theme !== undefined) set('theme', config.theme === 'light' ? 'light' : 'dark');
  if (config.lang !== undefined) {
    const code = String(config.lang || '').toLowerCase();
    set('lang', /^[a-z]{2,8}(-[a-z0-9]{2,8})?$/.test(code) ? code : 'ru');
  }
  if (config.verticalTabs !== undefined) set('verticalTabs', !!config.verticalTabs);
  if (config.tabSound !== undefined) set('tabSound', !!config.tabSound);
  if (config.noCookies !== undefined) set('noCookies', !!config.noCookies);
  if (config.blockThirdPartyCookies !== undefined) set('blockThirdPartyCookies', !!config.blockThirdPartyCookies);
  if (config.dnt !== undefined) set('dnt', !!config.dnt);
  if (config.referrerPolicy !== undefined) set('referrerPolicy', normalizeReferrerPolicy(config.referrerPolicy));
  if (config.privacyProfile !== undefined) set('privacyProfile', normalizePrivacyProfile(config.privacyProfile));
  if (config.anonymizeIP !== undefined) set('anonymizeIP', !!config.anonymizeIP);
  if (config.clearOnExit !== undefined) set('clearOnExit', !!config.clearOnExit);
  if (config.clearOnExitCategories !== undefined) set('clearOnExitCategories', clearOnExitMod.normalizeClearOnExit(config.clearOnExitCategories));
  if (config.downloadDir !== undefined) set('downloadDir', String(config.downloadDir || '').trim());
  if (config.askDownloadPath !== undefined) set('askDownloadPath', !!config.askDownloadPath);
  if (config.domain !== undefined) {
    const d = config.domain || {};
    set('domain', { enabled: !!d.enabled, url: String(d.url || '').trim() });
  }
  // Пресет профиля приватности применяется последним (авторитативно),
  // только когда профиль явно передан в этом запросе.
  if (config.privacyProfile !== undefined) {
    const preset = PRIVACY_PRESETS[normalizePrivacyProfile(config.privacyProfile)];
    if (preset) {
      for (const [k, v] of Object.entries(preset)) set(k, v);
    }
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

// Межоконный перенос вкладок: окно-получатель подтверждает dragId,
// все окна получают событие, исходное окно закрывает принятую вкладку.
ipcMain.handle('browser:tab-drag-consumed', (e, { dragId } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  if (typeof dragId !== 'string' || !dragId) return { ok: false };
  broadcastToShells('tab-drag-consumed', { dragId });
  return { ok: true };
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

// --- Диспетчер задач вкладок: CPU/память по процессам webContents ---
ipcMain.handle('browser:process-metrics', (e, { ids } = {}) => {
  if (!isTrustedShellSender(e)) return { error: 'forbidden' };
  try {
    const byPid = new Map();
    for (const m of app.getAppMetrics()) {
      byPid.set(m.pid, {
        pid: m.pid,
        type: String((m.type && (m.type.split(':')[0] || m.type)) || ''),
        cpu: Number((m.cpu && m.cpu.percentCPUUsage) || 0),
        memoryMB: Math.round(((m.memory && m.memory.workingSetSize) || 0) / 1024),
      });
    }
    const byId = {};
    for (const id of Array.isArray(ids) ? ids : []) {
      try {
        const wc = webContents.fromId(Number(id));
        if (!wc || wc.isDestroyed()) continue;
        const pid = wc.getOSProcessId();
        const m = byPid.get(pid);
        byId[id] = m || { pid, type: 'Tab', cpu: 0, memoryMB: 0 };
      } catch { /* ignore */ }
    }
    let cpu = 0, memoryMB = 0;
    for (const m of byPid.values()) { cpu += m.cpu; memoryMB += m.memoryMB; }
    return { byId, total: { cpu: Math.round(cpu * 10) / 10, memoryMB, processes: byPid.size, systemMemoryMB: Math.round(os.totalmem() / 1048576) } };
  } catch (err) {
    return { error: err && err.message ? err.message : 'metrics-failed' };
  }
});

// --- Щит (Brave Shields-стиль): статистика, посайтовые настройки, списки ---
function globalShieldCfg() {
  return {
    adBlockEnabled: get('adBlockEnabled'),
    trackerBlockEnabled: get('trackerBlockEnabled'),
    noCookies: get('noCookies'),
    blockThirdPartyCookies: get('blockThirdPartyCookies'),
    forceHttps: get('forceHttps'),
    blockScripts: get('blockScripts'),
  };
}
// Режим и seed для гостевого preload (document-start). Синхронно: шим должен
// встать раньше первого скрипта страницы. Возвращаются только несекретные данные.
ipcMain.on('guest:settings', (event) => {
  let url = '';
  try { url = (event.senderFrame && event.senderFrame.url) || event.sender.getURL() || ''; } catch { /* ignore */ }
  event.returnValue = fpPolicy.guestSettings({
    preset: get('fingerprintProtection'),
    shields: get('shields') || {},
    url,
    oauthCompat: get('oauthCompat'),
    seed: FP_SEED,
  });
});
ipcMain.handle('shields:get', (e, { origin, wcId } = {}) => {
  if (!isTrustedShellSender(e)) return { error: 'forbidden' };
  const o = originOf(origin || '');
  const shields = get('shields') || {};
  return {
    origin: o,
    effective: filterMod.effectiveShield(globalShieldCfg(), shields, o),
    site: shields[o] || {},
    counts: getCounts(wcId),
    listsDir: filterEngine ? filterEngine.dir : filterListsDir(),
  };
});
ipcMain.handle('shields:set', (e, { origin, key, value } = {}) => {
  if (!isTrustedShellSender(e)) return { error: 'forbidden' };
  const o = originOf(origin || '');
  if (!o) return { error: 'bad-origin' };
  const shields = { ...(get('shields') || {}) };
  const entry = { ...(shields[o] || {}) };
  if (['adBlock', 'trackerBlock', 'scripts', 'httpsUpgrade', 'fingerprint', 'aggressive'].includes(key)) {
    if (value === null || value === undefined) delete entry[key];
    else entry[key] = !!value;
  } else if (key === 'cookieMode') {
    if (!value || value === 'default') delete entry.cookieMode;
    else if (filterMod.COOKIE_MODES.includes(value)) entry.cookieMode = value;
    else return { error: 'bad-value' };
  } else {
    return { error: 'bad-key' };
  }
  if (Object.keys(entry).length) shields[o] = entry; else delete shields[o];
  set('shields', shields);
  return { ok: true, origin: o, site: entry, effective: filterMod.effectiveShield(globalShieldCfg(), shields, o) };
});
ipcMain.handle('shields:reset-site', (e, { origin } = {}) => {
  if (!isTrustedShellSender(e)) return { error: 'forbidden' };
  const o = originOf(origin || '');
  if (!o) return { error: 'bad-origin' };
  const shields = { ...(get('shields') || {}) };
  delete shields[o];
  set('shields', shields);
  return { ok: true, effective: filterMod.effectiveShield(globalShieldCfg(), shields, o), site: {} };
});
// Обновление списков фильтров с официальных источников в userData/filter-lists.
ipcMain.handle('shields:update-lists', async (e) => {
  if (!isTrustedShellSender(e)) return { error: 'forbidden' };
  const dir = path.join(app.getPath('userData'), 'filter-lists');
  const sources = [
    ['easylist.txt', 'https://easylist.to/easylist/easylist.txt'],
    ['easyprivacy.txt', 'https://easylist.to/easylist/easyprivacy.txt'],
  ];
  const download = (url) => new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: 60000, headers: { 'User-Agent': buildUserAgent(process.platform) } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        download(new URL(res.headers.location, url).href).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) { res.resume(); reject(new Error('http-' + res.statusCode)); return; }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout')));
  });
  try {
    fs.mkdirSync(dir, { recursive: true });
    const sizes = {};
    for (const [file, url] of sources) {
      const buf = await download(url);
      fs.writeFileSync(path.join(dir, file), buf);
      sizes[file] = buf.length;
    }
    loadFilterEngine(true);
    return { ok: true, dir, sizes, at: Date.now() };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'update-failed' };
  }
});

// Скриншот из редактора (уже размеченный в renderer): PNG dataUrl → файл + клипборд,
// либо только клипборд (copyOnly).
ipcMain.handle('browser:save-screenshot', (e, { dataUrl, copyOnly } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  try {
    const s = String(dataUrl || '');
    if (!/^data:image\/png;base64,/i.test(s)) return { ok: false, error: 'bad-data' };
    const img = nativeImage.createFromDataURL(s);
    if (!img || img.isEmpty()) return { ok: false, error: 'empty-image' };
    try { clipboard.writeImage(img); } catch (e2) { console.error('[MAIN] Ошибка клипборда:', e2 && e2.message); }
    if (copyOnly) return { ok: true, copied: true };
    const dir = path.join(app.getPath('userData'), 'screenshots');
    fs.mkdirSync(dir, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `Mix-edit-${ts}.png`;
    const filePath = path.join(dir, fileName);
    fs.writeFileSync(filePath, img.toPNG());
    return { ok: true, path: filePath, fileName, size: img.getSize() };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'save-failed' };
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
  // Экспорт паролей даёт plaintext: он должен подчиняться master-паролю.
  if (kind === 'passwords' && !isPasswordsUnlocked()) return { ok: false, error: 'locked' };
  return ieExportData(kind, format, e, savePath);
});
ipcMain.handle('browser:import-data', (e, { kind, filePath }) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  if (kind === 'passwords' && !isPasswordsUnlocked()) return { ok: false, error: 'locked' };
  return ieImportData(kind, e, filePath);
});
ipcMain.handle('browser:history-remove-entry', (e, { url }) => {
  if (typeof url === 'string') browserHistory.removeEntry(url);
  return true;
});

// Удаление истории за период (группы в панели истории): from/to — мс эпохи.
ipcMain.handle('browser:history-remove-range', (e, { from, to } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const removed = browserHistory.removeRange(from, to);
  return { ok: true, removed };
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
  const proxyCfg = getProxyConfig();
  const parsed = proxyConfigMod.parseHostPort(proxyCfg.torProxy) || { host: '127.0.0.1', port: 9050 };
  const port = parsed.port;
  const host = parsed.host;
  const torEnabledNow = proxyCfg.mode === 'tor';
  const torProxyNow = proxyCfg.torProxy;

  return new Promise((resolve) => {
    const socket = new net.Socket();
    let resolved = false;
    const timeout = setTimeout(() => {
      resolved = true;
      socket.destroy();
      resolve({ available: false, enabled: torEnabledNow, proxy: torProxyNow });
    }, 2500);

    socket.on('connect', () => {
      resolved = true;
      clearTimeout(timeout);
      socket.destroy();
      resolve({ available: true, enabled: torEnabledNow, proxy: torProxyNow });
    });
    socket.on('error', () => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeout);
        resolve({ available: false, enabled: torEnabledNow, proxy: torProxyNow });
      }
    });
    socket.connect(port, host);
  });
});

ipcMain.handle('browser:platform', () => process.platform);

// Диагностика падений: список/очистка/папка отчётов.
// Языковые пакеты: встроенные (lang-packs/ в приложении) + пользовательские
// в userData/lang-packs. Встроенные регистрируются первыми, пользовательские
// перекрывают их по коду/ключам (renderer мерджит каталоги последовательно).
function langPacksDir() { return path.join(app.getPath('userData'), 'lang-packs'); }
function builtinLangPacksDir() { return path.join(__dirname, 'lang-packs'); }

function readLangPacksFrom(dir, out) {
  try {
    if (!dir || !fs.existsSync(dir)) return;
    for (const file of fs.readdirSync(dir).filter((f) => /\.json$/i.test(f)).slice(0, 30)) {
      try {
        const pack = validatePack(JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')));
        if (pack) out.push({ ...pack, file });
      } catch { /* ignore bad file */ }
    }
  } catch { /* ignore */ }
}

ipcMain.handle('browser:lang-packs-list', (e) => {
  if (!isTrustedShellSender(e)) return [];
  const out = [];
  readLangPacksFrom(builtinLangPacksDir(), out);
  readLangPacksFrom(langPacksDir(), out);
  return out;
});

ipcMain.handle('browser:lang-packs-open', async (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  try {
    const dir = langPacksDir();
    fs.mkdirSync(dir, { recursive: true });
    await shell.openPath(dir);
    return { ok: true };
  } catch (err) { return { ok: false, error: err && err.message }; }
});

ipcMain.handle('browser:crash-reports-list', (e) => {
  if (!isTrustedShellSender(e)) return [];
  return crashReport.listReports(crashReportsDir(), 20);
});
ipcMain.handle('browser:crash-reports-clear', (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  return { ok: crashReport.clearReports(crashReportsDir()) };
});
ipcMain.handle('browser:crash-reports-open', async (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  try {
    const dir = crashReportsDir();
    fs.mkdirSync(dir, { recursive: true });
    await shell.openPath(dir);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err && err.message };
  }
});

// Цвет overlay-кнопок окна под текущую тему (Windows frameless title bar).
ipcMain.handle('browser:titlebar-overlay', (e, opts = {}) => {
  try {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win || win.isDestroyed()) return { ok: false };
    if (!IS_WINDOWS || typeof win.setTitleBarOverlay !== 'function') return { ok: false };
    const color = /^#[0-9a-f]{6}$/i.test(String(opts.color || '')) ? opts.color : '#060e1a';
    const symbolColor = /^#[0-9a-f]{6}$/i.test(String(opts.symbolColor || '')) ? opts.symbolColor : '#eef1f6';
    win.setTitleBarOverlay({ color, symbolColor, height: 36 });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'overlay-error' };
  }
});
ipcMain.handle('browser:app-version', () => ({ version: app.getVersion(), isPackaged: app.isPackaged }));

// Диагностика из рендерера в лог main-процесса (в проде пишется в userData/logs).
ipcMain.handle('browser:log-error', (e, payload = {}) => {
  if (!isTrustedShellSender(e)) return false;
  try {
    const p = payload || {};
    console.error('[RENDERER]', String(p.message || '').slice(0, 500),
      p.source ? ('at ' + String(p.source).slice(0, 200)) : '', p.line || '',
      p.stack ? ('\n' + String(p.stack).slice(0, 2000)) : '');
  } catch { /* ignore */ }
  return true;
});

// Подсказки поиска для адресной строки: запрос идёт на ваш MIX Search,
// а не в Google. При недоступности настроенного сервера пробуем локальный.
ipcMain.handle('browser:suggest', async (e, { query } = {}) => {
  if (!isTrustedShellSender(e)) return [];
  const q = String(query || '').trim();
  if (q.length < 2 || !get('searchSuggest')) return [];
  const bases = [];
  try {
    const b = String(get('searchServerUrl') || '').trim().replace(/\/+$/, '');
    if (b) bases.push(b);
  } catch { /* ignore */ }
  if (!bases.includes('http://127.0.0.1:3456')) bases.push('http://127.0.0.1:3456');
  for (const base of bases) {
    try {
      const res = await net.fetch(base + '/api/suggest?q=' + encodeURIComponent(q), { signal: AbortSignal.timeout(2500) });
      if (!res || !res.ok) continue;
      const data = await res.json();
      const arr = Array.isArray(data) ? data : (data && Array.isArray(data.suggestions) ? data.suggestions : []);
      return arr.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 8);
    } catch { /* try next base */ }
  }
  return [];
});

// Перевод страниц через пользовательский сервер LibreTranslate (по умолчанию выключен).
ipcMain.handle('browser:translate', async (e, { texts, target } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  if (!Array.isArray(texts) || !texts.length) return { ok: false, error: 'empty' };
  const clean = texts.slice(0, 200).map((s) => String(s == null ? '' : s).slice(0, 5000));
  if (clean.reduce((n, s) => n + s.length, 0) > 100000) return { ok: false, error: 'too-large' };

  const endpoint = String(get('translateEndpoint') || '').trim().replace(/\/+$/, '');
  const targetLangFallback = String(target || get('translateTarget') || 'ru').slice(0, 8);
  if (!endpoint) {
    // Встроенный перевод без своего сервера: публичный MyMemory API.
    // Пользователь может отключить (текст уходит третьей стороне).
    if (get('translatePublicFallback') === false) return { ok: false, error: 'not-configured' };
    try {
      const out = [];
      let requests = 0;
      for (const text of clean) {
        if (!text.trim()) { out.push(text); continue; }
        const src = translateUtils.guessLang(text);
        if (src === targetLangFallback) { out.push(text); continue; }
        for (const chunk of translateUtils.splitForPublicTranslate(text)) {
          if (requests++ >= 60) { out.push(chunk); continue; }
          try {
            const url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(chunk) + '&langpair=' + encodeURIComponent(src + '|' + targetLangFallback);
            const res = await net.fetch(url, { signal: AbortSignal.timeout(15000) });
            if (!res.ok) { out.push(chunk); continue; }
            const data = await res.json();
            const tr = data && data.responseData && typeof data.responseData.translatedText === 'string' ? data.responseData.translatedText : '';
            const bad = !tr || data.responseStatus !== 200 || /MYMEMORY WARNING|QUOTA|INVALID/i.test(tr);
            out.push(bad ? chunk : tr);
          } catch { out.push(chunk); }
        }
      }
      return { ok: true, translations: out, provider: 'mymemory', target: targetLangFallback };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'translate-failed' };
    }
  }
  let base;
  try { base = new URL(endpoint); } catch { return { ok: false, error: 'bad-endpoint' }; }
  if (base.protocol !== 'https:' && base.hostname !== '127.0.0.1' && base.hostname !== 'localhost') {
    return { ok: false, error: 'insecure-endpoint' };
  }

  const targetLang = String(target || get('translateTarget') || 'ru').slice(0, 8);
  const apiKey = String(get('translateApiKey') || '');
  const out = [];

  const callTranslate = async (q) => {
    const body = { q, source: 'auto', target: targetLang, format: 'text' };
    if (apiKey) body.api_key = apiKey;
    const res = await net.fetch(endpoint + '/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error('provider-http-' + res.status);
    const data = await res.json();
    return data ? data.translatedText : null;
  };

  try {
    for (let i = 0; i < clean.length; i += 10) {
      const chunk = clean.slice(i, i + 10);
      const tr = await callTranslate(chunk);
      if (Array.isArray(tr)) out.push(...tr.map((x) => String(x == null ? '' : x)));
      else if (typeof tr === 'string' && chunk.length === 1) out.push(tr);
      else {
        // Провайдер не принял массив: переводим по одному.
        for (const one of chunk) {
          try {
            const single = await callTranslate(one);
            out.push(typeof single === 'string' ? single : one);
          } catch { out.push(one); }
        }
      }
    }
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'translate-failed', translations: out };
  }
  return { ok: true, translations: out.slice(0, clean.length) };
});

// --- Профили: список, создание, переименование, удаление, переключение (с перезапуском) ---
ipcMain.handle('browser:profiles-list', () => {
  const state = profiles.load(PROFILE_BASE);
  return { active: state.active, current: ACTIVE_PROFILE.id, profiles: state.profiles };
});
ipcMain.handle('browser:profile-create', (e, { name } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const state = profiles.load(PROFILE_BASE);
  const { cfg, profile } = profiles.createProfile(state, name);
  profiles.save(PROFILE_BASE, cfg);
  return { ok: true, profile };
});
ipcMain.handle('browser:profile-rename', (e, { id, name } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const state = profiles.load(PROFILE_BASE);
  profiles.save(PROFILE_BASE, profiles.renameProfile(state, id, name));
  return { ok: true };
});
ipcMain.handle('browser:profile-delete', async (e, { id } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const state = profiles.load(PROFILE_BASE);
  const target = state.profiles.find((p) => p.id === id);
  if (!target || id === 'default' || id === state.active) return { ok: false, error: 'not-allowed' };
  const isEn = get('lang') === 'en';
  const res = await dialog.showMessageBox({
    type: 'warning',
    title: isEn ? 'Delete profile' : 'Удалить профиль',
    message: isEn ? `Delete profile “${target.name}”?` : `Удалить профиль «${target.name}»?`,
    detail: isEn
      ? 'The profile disappears from the list. Its files on disk are not deleted.'
      : 'Профиль исчезнет из списка. Его файлы на диске не удаляются.',
    buttons: isEn ? ['Delete', 'Cancel'] : ['Удалить', 'Отмена'],
    defaultId: 1,
    cancelId: 1,
  });
  if (res.response !== 0) return { ok: false, canceled: true };
  profiles.save(PROFILE_BASE, profiles.deleteProfile(state, id));
  return { ok: true };
});
ipcMain.handle('browser:profile-switch', async (e, { id } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const state = profiles.load(PROFILE_BASE);
  const target = state.profiles.find((p) => p.id === id);
  if (!target) return { ok: false, error: 'not-found' };
  if (id === state.active) return { ok: true, same: true };
  const isEn = get('lang') === 'en';
  const res = await dialog.showMessageBox({
    type: 'question',
    title: isEn ? 'Switch profile' : 'Сменить профиль',
    message: isEn ? `Switch to profile “${target.name}”?` : `Переключиться на профиль «${target.name}»?`,
    detail: isEn ? 'The browser will restart to apply the profile.' : 'Браузер перезапустится, чтобы применить профиль.',
    buttons: isEn ? ['Switch', 'Cancel'] : ['Переключить', 'Отмена'],
    defaultId: 1,
    cancelId: 1,
  });
  if (res.response !== 0) return { ok: false, canceled: true };
  profiles.save(PROFILE_BASE, { ...state, active: id });
  setTimeout(() => {
    try { app.relaunch(); app.exit(0); } catch (e2) { console.error('[MAIN] Ошибка перезапуска профиля:', e2 && e2.message); }
  }, 500);
  return { ok: true, restarting: true };
});

// --- Синхронизация профиля через общую папку ---
function syncFilePath() {
  const dir = String(get('syncDir') || '').trim();
  if (!dir) return null;
  return path.join(dir, 'mix-sync-' + ACTIVE_PROFILE.id + '.json');
}

ipcMain.handle('browser:sync-choose-dir', async (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  try {
    const win = BrowserWindow.fromWebContents(e.sender);
    const opts = {
      properties: ['openDirectory', 'createDirectory'],
      title: get('lang') === 'en' ? 'Sync folder' : 'Папка синхронизации',
    };
    const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
    if (res.canceled || !res.filePaths.length) return { ok: false, canceled: true };
    set('syncDir', res.filePaths[0]);
    return { ok: true, dir: res.filePaths[0] };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'dialog-error' };
  }
});

function buildSyncBundle() {
  return profileSync.buildBundle({
    profileId: ACTIVE_PROFILE.id,
    profileName: ACTIVE_PROFILE.name,
    config: store.store,
    bookmarks: ieExportBookmarksData().items,
    history: ieExportHistoryData().items,
    searchHistory: (searchHistory.searches || []).map((s) => ({ query: s.query })),
    readingList: (() => { try { return readingList.list().map((r) => ({ url: r.url, title: r.title })); } catch { return []; } })(),
    namedSessions: get('namedSessions') || [],
  });
}

ipcMain.handle('browser:sync-export', async (e, { passphrase } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const file = syncFilePath();
  if (!file) return { ok: false, error: 'no-dir' };
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const bundle = buildSyncBundle();
    let text = JSON.stringify(bundle, null, 2);
    const encrypted = !!(passphrase && String(passphrase).length);
    if (encrypted) text = JSON.stringify(profileSync.encryptBundle(text, String(passphrase)));
    fs.writeFileSync(file, text, { mode: 0o600 });
    return {
      ok: true,
      path: file,
      encrypted,
      exportedAt: bundle.exportedAt,
      counts: {
        bookmarks: bundle.bookmarks.length,
        history: bundle.history.length,
        searchHistory: bundle.searchHistory.length,
      },
    };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'export-failed' };
  }
});

async function importSyncText(text, passphrase) {
  let raw = null;
  try { raw = JSON.parse(text); } catch { raw = null; }
  if (profileSync.isEncryptedBundle(raw)) {
    if (!passphrase) return { ok: false, error: 'passphrase-required' };
    try { text = profileSync.decryptBundle(raw, String(passphrase)); } catch { return { ok: false, error: 'bad-passphrase' }; }
  }
  const parsed = profileSync.parseBundle(text);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const bundle = parsed.bundle;

  const localBookmarks = profileSync.flattenBookmarks(ieExportBookmarksData().items);
  const bookmarksToAdd = profileSync.mergeBookmarks(localBookmarks, profileSync.flattenBookmarks(bundle.bookmarks));
  const localHistory = browserHistory.data || [];
  const localHistoryUrls = new Set(localHistory.map((h) => h.url));
  const historyToAdd = profileSync.mergeHistory(localHistory, bundle.history).filter((h) => !localHistoryUrls.has(h.url));
  const localQueries = (searchHistory.searches || []).map((s) => s.query);
  const searchToAdd = profileSync.mergeSearchHistory(localQueries, bundle.searchHistory);

  const isEn = get('lang') === 'en';
  const res = await dialog.showMessageBox({
    type: 'question',
    title: isEn ? 'Import profile data' : 'Импорт данных профиля',
    message: isEn ? 'Apply the synced profile data?' : 'Применить данные профиля из папки синхронизации?',
    detail: (isEn ? 'Source: ' : 'Источник: ') + (bundle.exportedAt || '?') + '\n' +
      (isEn ? 'New bookmarks: ' : 'Новых закладок: ') + bookmarksToAdd.length + '\n' +
      (isEn ? 'New history entries: ' : 'Новых записей истории: ') + historyToAdd.length + '\n' +
      (isEn ? 'Settings: ' : 'Настроек: ') + Object.keys(bundle.config).length,
    buttons: isEn ? ['Import', 'Cancel'] : ['Импортировать', 'Отмена'],
    defaultId: 1,
    cancelId: 1,
  });
  if (res.response !== 0) return { ok: false, canceled: true };

  let addedBookmarks = 0, addedHistory = 0, addedSearch = 0;
  for (const item of bookmarksToAdd) {
    try { const r = bookmarks.addBookmark(item.url, item.title, 'root'); if (r && r.success) addedBookmarks++; } catch { /* ignore */ }
  }
  for (const entry of historyToAdd) {
    try { const r = browserHistory.importEntry(entry); if (r && r.ok) addedHistory++; } catch { /* ignore */ }
  }
  for (const q of searchToAdd) {
    try { searchHistory.add(q, 1, 'sync'); addedSearch++; } catch { /* ignore */ }
  }
  for (const [key, value] of Object.entries(bundle.config)) {
    try { set(key, value); } catch { /* ignore */ }
  }
  try { broadcastToShells('bookmarks:changed'); } catch { /* ignore */ }
  return {
    ok: true,
    added: { bookmarks: addedBookmarks, history: addedHistory, searchHistory: addedSearch },
    config: bundle.config,
    restartRequired: true,
  };
}

ipcMain.handle('browser:sync-import', async (e, { passphrase } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const file = syncFilePath();
  if (!file) return { ok: false, error: 'no-dir' };
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return { ok: false, error: 'read-failed' }; }
  return importSyncText(text, passphrase);
});

// --- WebDAV-синхронизация (тот же бандл, E2E-шифрование парольной фразой) ---
function protectSecret(value) {
  try {
    const { safeStorage } = require('electron');
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      return { enc: safeStorage.encryptString(String(value)).toString('base64') };
    }
  } catch { /* ignore */ }
  return { plain: String(value) };
}
function unprotectSecret(obj) {
  if (!obj || typeof obj !== 'object') return '';
  if (obj.enc) {
    try {
      const { safeStorage } = require('electron');
      return safeStorage.decryptString(Buffer.from(obj.enc, 'base64'));
    } catch { return ''; }
  }
  return obj.plain || '';
}
function webdavTarget() {
  const base = String(get('webdavUrl') || '').trim();
  if (!base) return null;
  try {
    const url = new URL(base.endsWith('/') ? base : base + '/');
    if (url.protocol !== 'https:' && url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') return null;
    return new URL('mix-sync-' + ACTIVE_PROFILE.id + '.json', url).href;
  } catch { return null; }
}
function webdavHeaders(extra) {
  const headers = { ...(extra || {}) };
  const user = String(get('webdavUser') || '');
  const pass = unprotectSecret(get('webdavPassword', null));
  if (user || pass) headers.Authorization = 'Basic ' + Buffer.from(user + ':' + pass).toString('base64');
  return headers;
}

ipcMain.handle('browser:webdav-upload', async (e, { passphrase } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const target = webdavTarget();
  if (!target) return { ok: false, error: 'no-url' };
  try {
    const bundle = buildSyncBundle();
    let text = JSON.stringify(bundle, null, 2);
    const encrypted = !!(passphrase && String(passphrase).length);
    if (encrypted) text = JSON.stringify(profileSync.encryptBundle(text, String(passphrase)));
    const res = await net.fetch(target, { method: 'PUT', headers: webdavHeaders({ 'Content-Type': 'application/json' }), body: text });
    if (!res.ok) return { ok: false, error: 'http-' + res.status };
    return { ok: true, url: target, encrypted, exportedAt: bundle.exportedAt };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'upload-failed' };
  }
});

ipcMain.handle('browser:webdav-download', async (e, { passphrase } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const target = webdavTarget();
  if (!target) return { ok: false, error: 'no-url' };
  try {
    const res = await net.fetch(target, { headers: webdavHeaders({}) });
    if (res.status === 404) return { ok: false, error: 'not-found' };
    if (!res.ok) return { ok: false, error: 'http-' + res.status };
    return await importSyncText(await res.text(), passphrase);
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'download-failed' };
  }
});

// --- Импорт из других браузеров (Chrome/Edge/Brave/Firefox) ---
// Профили Chromium-браузеров: Default и Profile N с файлами закладок/истории.
function chromiumProfiles(base, browserName) {
  const out = [];
  let names = [];
  try { names = fs.readdirSync(base); } catch { return out; }
  for (const name of names) {
    if (name !== 'Default' && !/^Profile \d+$/.test(name)) continue;
    const dir = path.join(base, name);
    const bookmarksFile = path.join(dir, 'Bookmarks');
    const historyFile = path.join(dir, 'History');
    if (!fs.existsSync(bookmarksFile) && !fs.existsSync(historyFile)) continue;
    out.push({ id: browserName.toLowerCase().replace(/\s+/g, '-') + ':' + name, name: browserName + (name === 'Default' ? '' : ' (' + name + ')'), kind: 'chromium', bookmarksFile, historyFile });
  }
  return out;
}
function browserImportSources() {
  const local = process.env.LOCALAPPDATA || '';
  const roaming = process.env.APPDATA || '';
  const list = [];
  for (const [id, name, base] of [
    ['chrome', 'Google Chrome', path.join(local, 'Google', 'Chrome', 'User Data')],
    ['edge', 'Microsoft Edge', path.join(local, 'Microsoft', 'Edge', 'User Data')],
    ['brave', 'Brave', path.join(local, 'BraveSoftware', 'Brave-Browser', 'User Data')],
  ]) {
    for (const p of chromiumProfiles(base, name)) { p.id = id + ':' + p.id.split(':').pop(); list.push(p); }
  }
  try {
    const ffDir = path.join(roaming, 'Mozilla', 'Firefox', 'Profiles');
    for (const name of fs.readdirSync(ffDir)) {
      const placesFile = path.join(ffDir, name, 'places.sqlite');
      if (!fs.existsSync(placesFile)) continue;
      list.push({ id: 'firefox:' + name, name: 'Firefox (' + name + ')', kind: 'firefox', placesFile });
      break;
    }
  } catch { /* ignore */ }
  return list;
}
// sqlite чужого браузера может быть залочен: работаем с копией.
function readSqliteRows(file, sql) {
  if (!DatabaseSync || !file) return [];
  const tmp = path.join(app.getPath('temp'), 'mix-import-' + process.pid + '-' + Date.now() + '.sqlite');
  try {
    fs.copyFileSync(file, tmp);
    const db = new DatabaseSync(tmp, { readOnly: true });
    try { return db.prepare(sql).all(); } finally { db.close(); }
  } catch {
    return [];
  } finally {
    try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
  }
}
ipcMain.handle('browser:import-browsers-scan', (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const sources = browserImportSources().map((s) => ({
    id: s.id,
    name: s.name,
    bookmarks: s.kind === 'firefox' ? !!DatabaseSync : !!s.bookmarksFile,
    history: s.kind === 'firefox' ? !!DatabaseSync : (!!s.historyFile && !!DatabaseSync),
  }));
  return { ok: true, sources };
});
ipcMain.handle('browser:import-browsers-apply', async (e, { id, bookmarks: wantBookmarks, history: wantHistory } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const src = browserImportSources().find((s) => s.id === id);
  if (!src) return { ok: false, error: 'not-found' };
  let items = [];
  let hist = [];
  if (src.kind === 'firefox') {
    if (wantBookmarks) {
      const rows = readSqliteRows(src.placesFile, 'SELECT p.url AS url, b.title AS title, "" AS folder FROM moz_bookmarks b JOIN moz_places p ON p.id = b.fk WHERE b.type = 1 AND p.url LIKE "http%"');
      items = importMod.firefoxBookmarks(rows);
    }
    if (wantHistory) {
      const rows = readSqliteRows(src.placesFile, 'SELECT url, title, visit_count AS visits, last_visit_date AS lastVisit FROM moz_places WHERE visit_count > 0 AND url LIKE "http%"');
      hist = importMod.historyRows(rows, (x) => Math.round((Number(x) || 0) / 1000));
    }
  } else {
    if (wantBookmarks && src.bookmarksFile) {
      try { items = importMod.chromiumBookmarks(JSON.parse(fs.readFileSync(src.bookmarksFile, 'utf8'))); } catch { items = []; }
    }
    if (wantHistory && src.historyFile) {
      const rows = readSqliteRows(src.historyFile, 'SELECT url, title, visit_count AS visits, last_visit_time AS lastVisit FROM urls WHERE visit_count > 0 AND url LIKE "http%"');
      hist = importMod.historyRows(rows, importMod.chromiumTimeToMs);
    }
  }
  let existingBm = [];
  try { existingBm = profileSync.flattenBookmarks(ieExportBookmarksData().items); } catch { existingBm = []; }
  const toAdd = importMod.mergeBookmarks(existingBm, items);
  const existingHist = new Set((browserHistory.data || []).map((h) => h.url));
  const histAdd = hist.filter((h) => !existingHist.has(h.url));
  let addedBookmarks = 0;
  let addedHistory = 0;
  for (const it of toAdd) {
    try { const r = bookmarks.addBookmark(it.url, it.title, 'root'); if (r && r.success) addedBookmarks++; } catch { /* ignore */ }
  }
  for (const h of histAdd) {
    try { const r = browserHistory.importEntry({ ...h, visitCount: h.visits }); if (r && r.ok) addedHistory++; } catch { /* ignore */ }
  }
  if (addedBookmarks) { try { broadcastToShells('bookmarks:changed'); } catch { /* ignore */ } }
  return { ok: true, added: { bookmarks: addedBookmarks, history: addedHistory } };
});

// --- Фоновая автосинхронизация (WebDAV по расписанию) ---
// Политика конфликтов: union-слияние (planMerge) — локальные записи никогда не
// удаляются, совпадения объединяются (max визитов/последняя дата), настройки в
// фоне НЕ перезаписываются (их переносит ручной импорт).
function applySyncedBundle(bundle) {
  const plan = profileSync.planMerge({
    bookmarks: profileSync.flattenBookmarks(ieExportBookmarksData().items),
    history: browserHistory.data || [],
    searchQueries: (searchHistory.searches || []).map((s) => s.query),
    readingList: (() => { try { return readingList.list(); } catch { return []; } })(),
    namedSessions: get('namedSessions') || [],
  }, bundle);
  let addedBookmarks = 0, addedHistory = 0, addedSearch = 0;
  for (const item of plan.bookmarksToAdd) {
    try { const r = bookmarks.addBookmark(item.url, item.title, 'root'); if (r && r.success) addedBookmarks++; } catch { /* ignore */ }
  }
  for (const entry of plan.historyToAdd) {
    try { const r = browserHistory.importEntry(entry); if (r && r.ok) addedHistory++; } catch { /* ignore */ }
  }
  for (const q of plan.searchToAdd) {
    try { searchHistory.add(q, 1, 'sync'); addedSearch++; } catch { /* ignore */ }
  }
  let addedReading = 0;
  for (const r of plan.readingToAdd || []) {
    try { readingList.add(r.url, r.title); addedReading++; } catch { /* ignore */ }
  }
  let addedSessions = 0;
  if ((plan.sessionsToAdd || []).length) {
    try {
      const merged = namedSessionsMod.normalizeNamedSessions([...(plan.sessionsToAdd || []), ...(get('namedSessions') || [])]);
      set('namedSessions', merged);
      addedSessions = (plan.sessionsToAdd || []).length;
    } catch { /* ignore */ }
  }
  if (addedBookmarks) { try { broadcastToShells('bookmarks:changed'); } catch { /* ignore */ } }
  return {
    added: { bookmarks: addedBookmarks, history: addedHistory, searchHistory: addedSearch, readingList: addedReading, namedSessions: addedSessions },
    conflicts: plan.conflicts,
  };
}

let autoSyncTimer = null;
let autoSyncBusy = false;
let autoSyncLast = null;
function autoSyncStatus() { return autoSyncLast || { ok: null }; }
function setAutoSyncStatus(st) {
  autoSyncLast = st;
  try { broadcastToShells('sync:status', st); } catch { /* ignore */ }
}

async function runAutoSync(trigger) {
  if (autoSyncBusy) return { ok: false, error: 'busy' };
  const target = webdavTarget();
  if (!target) {
    const st = { ok: false, error: 'no-url', at: Date.now(), trigger };
    setAutoSyncStatus(st);
    return st;
  }
  autoSyncBusy = true;
  try {
    const pass = unprotectSecret(get('syncPassphrase', null));
    // 1) Тянем удалённый бандл (404 = первый запуск, синхронизировать нечего).
    let remoteBundle = null;
    try {
      const res = await net.fetch(target, { headers: webdavHeaders({}) });
      if (res.ok) {
        let text = await res.text();
        let raw = null;
        try { raw = JSON.parse(text); } catch { raw = null; }
        if (profileSync.isEncryptedBundle(raw)) {
          if (!pass) {
            const st = { ok: false, error: 'passphrase-required', at: Date.now(), trigger };
            setAutoSyncStatus(st);
            return st;
          }
          try { text = profileSync.decryptBundle(raw, pass); } catch {
            const st = { ok: false, error: 'bad-passphrase', at: Date.now(), trigger };
            setAutoSyncStatus(st);
            return st;
          }
        }
        const parsed = profileSync.parseBundle(text);
        if (parsed.ok) remoteBundle = parsed.bundle;
      } else if (res.status !== 404) {
        const st = { ok: false, error: 'http-' + res.status, at: Date.now(), trigger };
        setAutoSyncStatus(st);
        return st;
      }
    } catch {
      const st = { ok: false, error: 'download-failed', at: Date.now(), trigger };
      setAutoSyncStatus(st);
      return st;
    }
    // 2) Сливаем удалённое в локальное (без диалогов и без настройки).
    const merged = remoteBundle
      ? applySyncedBundle(remoteBundle)
      : { added: { bookmarks: 0, history: 0, searchHistory: 0 }, conflicts: { bookmarks: 0, history: 0, searchHistory: 0 } };
    // 3) Выгружаем объединённое состояние обратно.
    const bundle = buildSyncBundle();
    let text = JSON.stringify(bundle, null, 2);
    if (pass) text = JSON.stringify(profileSync.encryptBundle(text, pass));
    const up = await net.fetch(target, { method: 'PUT', headers: webdavHeaders({ 'Content-Type': 'application/json' }), body: text });
    const st = {
      ok: !!up.ok, at: Date.now(), trigger,
      added: merged.added, conflicts: merged.conflicts, encrypted: !!pass,
      error: up.ok ? undefined : 'http-' + up.status,
    };
    setAutoSyncStatus(st);
    return st;
  } finally {
    autoSyncBusy = false;
  }
}

function restartAutoSync() {
  if (autoSyncTimer) { clearInterval(autoSyncTimer); autoSyncTimer = null; }
  if (get('autoSyncEnabled') !== true) return;
  const interval = Math.max(5, Number(get('autoSyncIntervalMin')) || 15) * 60000;
  autoSyncTimer = setInterval(() => { runAutoSync('timer').catch(() => {}); }, interval);
  // Первый прогон после старта, когда окно уже поднято.
  setTimeout(() => { try { runAutoSync('startup').catch(() => {}); } catch { /* ignore */ } }, 30000);
}

ipcMain.handle('browser:auto-sync-now', async (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  return runAutoSync('manual');
});
ipcMain.handle('browser:auto-sync-status', (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  return autoSyncStatus();
});

// --- Автообновление ---
const { checkForUpdates, downloadUpdate, installUpdate } = require('./scripts/auto-updater');

ipcMain.handle('update:check', () => checkForUpdates());
ipcMain.handle('update:download', async (e, arg) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const res = await downloadUpdate(arg, (progress) => {
    try { broadcastToShells('update:progress', progress); } catch { /* ignore */ }
  });
  if (res && res.ok && res.filePath) {
    const isEn = get('lang') === 'en';
    const choice = await dialog.showMessageBox({
      type: 'question',
      title: isEn ? 'Update' : 'Обновление',
      message: isEn ? 'The installer has been downloaded. Install now?' : 'Установщик загружен. Установить сейчас?',
      detail: res.fileName || '',
      buttons: isEn ? ['Install', 'Later'] : ['Установить', 'Позже'],
      defaultId: 0,
      cancelId: 1,
    });
    if (choice.response === 0) return { ...res, ...installUpdate(res.filePath) };
  }
  return res;
});
ipcMain.handle('update:install', (e, filePath) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  return installUpdate(filePath);
});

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

// --- Аналитика в настройках: поиск (локальный сервер) + данные браузера ---
function readSearchAnalyticsFile() {
  try {
    const p = path.join(app.getPath('userData'), 'search-data', 'search-analytics.json');
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch { /* ignore */ }
  try { return searchAnalytics._read(); } catch { return {}; }
}
ipcMain.handle('browser:privacy-totals', (e) => {
  if (!isTrustedShellSender(e)) return null;
  return loadPrivacyTotals();
});
ipcMain.handle('browser:privacy-reset', (e) => {
  if (!isTrustedShellSender(e)) return { ok: false };
  privacyTotals = privacyStatsMod.sanitizeTotals(null);
  if (privacySaveTimer) { clearTimeout(privacySaveTimer); privacySaveTimer = null; }
  savePrivacyTotals();
  return { ok: true };
});

// --- Плейлист (Brave Playlist): сохранённые медиа со страниц ---
function playlistFile() { return path.join(app.getPath('userData'), 'playlist.json'); }
function loadPlaylist() {
  try { return playlistStore.normalizeList(JSON.parse(fs.readFileSync(playlistFile(), 'utf8'))); } catch { return []; }
}
function savePlaylist(list) {
  const data = playlistStore.normalizeList(list);
  try {
    const file = playlistFile();
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch (e) { console.error('[PLAYLIST] save:', e && e.message); }
  return data;
}
ipcMain.handle('browser:playlist-list', (e) => (isTrustedShellSender(e) ? loadPlaylist() : []));
ipcMain.handle('browser:playlist-add', (e, item) => {
  if (!isTrustedShellSender(e)) return { ok: false };
  const it = playlistStore.normalizeItem(item);
  if (!it) return { ok: false, error: 'invalid' };
  const list = loadPlaylist().filter((x) => x.id !== it.id);
  list.unshift(it);
  return { ok: true, item: it, list: savePlaylist(list) };
});
ipcMain.handle('browser:playlist-remove', (e, { id } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false };
  return { ok: true, list: savePlaylist(loadPlaylist().filter((x) => x.id !== String(id || ''))) };
});
ipcMain.handle('browser:playlist-clear', (e) => {
  if (!isTrustedShellSender(e)) return { ok: false };
  return { ok: true, list: savePlaylist([]) };
});

// --- Адреса для автозаполнения (шифруются ключом кошелька) ---
function addressesFile() { return path.join(app.getPath('userData'), 'addresses.json'); }
function loadAddressEntries() {
  try { const list = JSON.parse(fs.readFileSync(addressesFile(), 'utf8')); return Array.isArray(list) ? list : []; } catch { return []; }
}
function saveAddressEntries(list) {
  try {
    const file = addressesFile();
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(list), { mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch (e) { console.error('[ADDRESSES] save:', e && e.message); }
}
function listAddresses() {
  return loadAddressEntries().map((entry) => {
    try { return { id: entry.id, ...JSON.parse(decryptValue(entry.data)) }; } catch { return null; }
  }).filter(Boolean);
}
ipcMain.handle('browser:address-list', (e) => (isTrustedShellSender(e) ? listAddresses() : []));
ipcMain.handle('browser:address-set', (e, raw) => {
  if (!isTrustedShellSender(e)) return { ok: false };
  const a = addressMod.normalizeAddress(raw);
  if (!a) return { ok: false, error: 'invalid' };
  const id = String((raw && raw.id) || '').trim().slice(0, 40) || addressMod.addressId(a.label);
  let encrypted;
  try { encrypted = encryptValue(JSON.stringify(a)); } catch { return { ok: false, error: 'locked' }; }
  const list = loadAddressEntries().filter((x) => x.id !== id);
  list.unshift({ id, data: encrypted });
  saveAddressEntries(list.slice(0, addressMod.MAX_ADDRESSES));
  return { ok: true, id, list: listAddresses() };
});
ipcMain.handle('browser:address-delete', (e, { id } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false };
  saveAddressEntries(loadAddressEntries().filter((x) => x.id !== String(id || '')));
  return { ok: true, list: listAddresses() };
});
ipcMain.handle('browser:analytics', (e) => {
  if (!isTrustedShellSender(e)) return { error: 'forbidden' };
  try {
    const data = readSearchAnalyticsFile() || {};
    const queries = Array.isArray(data.queries) ? data.queries : [];
    const topQueries = queries.slice()
      .sort((a, b) => (b.count || 0) - (a.count || 0))
      .slice(0, 10)
      .map((q) => ({ query: q.query, count: q.count || 0, avgResults: q.avgResults || 0 }));
    const empty = Array.isArray(data.emptyResults) ? data.emptyResults : [];
    const emptyByQuery = {};
    for (const x of empty) {
      const k = (x && x.query) || '?';
      emptyByQuery[k] = (emptyByQuery[k] || 0) + 1;
    }
    const emptyTop = Object.entries(emptyByQuery)
      .sort((a, b) => b[1] - a[1]).slice(0, 10)
      .map(([query, count]) => ({ query, count }));
    const blocked = { ads: 0, trackers: 0, cookies: 0, scripts: 0 };
    for (const c of blockedCounts.values()) {
      for (const k of Object.keys(blocked)) blocked[k] += c[k] || 0;
    }
    let historyCount = 0;
    let bookmarksCount = 0;
    let downloadsCount = 0;
    try { historyCount = (browserHistory.data || []).length; } catch { /* ignore */ }
    try { bookmarksCount = ieExportBookmarksData().items.length; } catch { /* ignore */ }
    try { downloadsCount = downloads.getCompletedDownloads().length; } catch { /* ignore */ }
    return {
      search: {
        totalSearches: data.totalSearches || 0,
        uniqueQueries: queries.length,
        emptyResultsCount: empty.length,
        lastUpdated: data.lastUpdated || 0,
      },
      topQueries,
      emptyTop,
      browser: { history: historyCount, bookmarks: bookmarksCount, downloads: downloadsCount, blocked },
    };
  } catch (err) {
    return { error: err && err.message ? err.message : 'analytics-failed' };
  }
});

ipcMain.handle('privacy:safe-search-change', (e, value) => {
  set('searchSafeSearch', value);
  return { ok: true, safeSearch: value };
});
ipcMain.handle('privacy:no-cookies-change', (e, value) => {
  set('noCookies', value);
  try { reapplySessionSettings(); } catch { /* ignore */ }
  return { ok: true, noCookies: value };
});
ipcMain.handle('privacy:do-not-track-change', (e, value) => {
  set('dnt', value);
  try { reapplySessionSettings(); } catch { /* ignore */ }
  return { ok: true, doNotTrack: value };
});
ipcMain.handle('privacy:ip-anonymize-change', (e, value) => {
  set('anonymizeIP', value);
  try { reapplySessionSettings(); } catch { /* ignore */ }
  return { ok: true, anonymizeIP: value };
});
ipcMain.handle('privacy:stats-request', (e) => {
  return getPrivacyStats();
});
// Мобильные возможности реализуются нативной частью Capacitor, а не main-процессом Electron.
// Честно сообщаем об отсутствии поддержки вместо фейкового успеха.
ipcMain.handle('mobile:camera-capture', async () => ({ success: false, error: 'not-supported' }));
ipcMain.handle('mobile:filesystem-read-directory', async () => ({ success: false, error: 'not-supported' }));
ipcMain.handle('mobile:filesystem-read-file', async () => ({ success: false, error: 'not-supported' }));

ipcMain.handle('browser:save-window-state', (e, arg) => {
  // Поддерживать {id,state} и raw state.
  const state = arg && arg.state !== undefined ? arg.state : arg;
  set('windowState', state);
  return { ok: true };
});

// Сброс и экспорт настроек.
ipcMain.handle('browser:config-reset', async (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const isEn = get('lang') === 'en';
  const res = await dialog.showMessageBox({
    type: 'warning',
    title: isEn ? 'Reset settings' : 'Сбросить настройки',
    message: isEn ? 'Reset all settings to defaults?' : 'Сбросить все настройки на значения по умолчанию?',
    detail: isEn ? 'Bookmarks, history and passwords are kept.' : 'Закладки, история и пароли сохранятся.',
    buttons: isEn ? ['Reset', 'Cancel'] : ['Сбросить', 'Отмена'],
    defaultId: 1,
    cancelId: 1,
  });
  if (res.response !== 0) return { ok: false, canceled: true };
  try { store.clear(); return { ok: true }; } catch (err) { return { ok: false, error: err && err.message }; }
});

ipcMain.handle('browser:config-export', async (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  try {
    const win = BrowserWindow.fromWebContents(e.sender);
    const opts = { defaultPath: 'mix-settings.json', filters: [{ name: 'JSON', extensions: ['json'] }] };
    const res = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts);
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(res.filePath, JSON.stringify(store.store, null, 2), 'utf8');
    return { ok: true, path: res.filePath };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'export-error' };
  }
});

// ============================================================================
// IPC: Password Manager
// ============================================================================

// ============================================================================
// Master password (опциональная разблокировка менеджера паролей)
// ============================================================================
let _passwordsUnlocked = false;
function hasMasterPassword() { return vaultExists() || !!get('passwordMaster', null); }
function isPasswordsUnlocked() { return !hasMasterPassword() || _passwordsUnlocked; }
function hashMasterPassword(pw, saltHex) {
  return nodeCrypto.scryptSync(String(pw), Buffer.from(saltHex, 'hex'), 32).toString('hex');
}
function setMasterPassword(pw) {
  if (!pw || typeof pw !== 'string') return false;
  if (hasMasterPassword() && !_passwordsUnlocked) return false;
  try {
    const dataKey = getDataKey(); // ключ из vault (разблокирован) или ОС-хранилища
    writeVault(wrapDataKey(dataKey, pw));
    removeOsKey(); // без master-пароля ключ больше не доступен
    set('passwordMaster', null);
    setVaultKey(dataKey);
    _passwordsUnlocked = true;
    return true;
  } catch (e) {
    console.error('[MAIN] Master set:', e && e.message);
    return false;
  }
}

function clearMasterPassword() {
  if (!hasMasterPassword()) { _passwordsUnlocked = true; return true; }
  if (!_passwordsUnlocked) return false;
  try {
    const dataKey = getDataKey();
    storeOsKey(dataKey);
    removeVault();
    clearVaultKey();
    set('passwordMaster', null);
    _passwordsUnlocked = true;
    return true;
  } catch (e) {
    console.error('[MAIN] Master clear:', e && e.message);
    return false;
  }
}

function unlockPasswords(pw) {
  const vault = readVault();
  if (vault) {
    try {
      setVaultKey(unwrapDataKey(vault, pw));
      _passwordsUnlocked = true;
      try { passwordManager.migrateLegacyEntries(); } catch { /* ignore */ }
      return true;
    } catch { return false; }
  }
  const m = get('passwordMaster', null);
  if (!m) { _passwordsUnlocked = true; return true; }
  // Старый формат (только hash) → при успехе мигрируем в vault.
  try {
    const a = Buffer.from(hashMasterPassword(pw, m.salt), 'hex');
    const b = Buffer.from(m.hash, 'hex');
    if (a.length !== b.length || !nodeCrypto.timingSafeEqual(a, b)) return false;
    const dataKey = getDataKey();
    writeVault(wrapDataKey(dataKey, pw));
    removeOsKey();
    set('passwordMaster', null);
    setVaultKey(dataKey);
    _passwordsUnlocked = true;
    try { passwordManager.migrateLegacyEntries(); } catch { /* ignore */ }
    return true;
  } catch { return false; }
}
function lockPasswords() { _passwordsUnlocked = false; clearVaultKey(); }

// Get all saved passwords (metadata only, encrypted values not exposed)
ipcMain.handle('browser:passwords-list', (e) => {
  if (!isTrustedShellSender(e)) return [];
  if (!isPasswordsUnlocked()) return [];
  return passwordManager.listPasswords();
});

// Get password (requires authentication)
// Автозаполнение: какие логины сохранены для точного origin (пароли не отдаём).
// Заблокированное хранилище не раскрывает даже имена пользователей.
ipcMain.handle('browser:autofill-match', (e, { origin } = {}) => {
  if (!isTrustedShellSender(e)) return { locked: false, usernames: [] };
  const o = originOf(origin);
  if (!o) return { locked: false, usernames: [] };
  if (!isPasswordsUnlocked()) return { locked: true, usernames: [] };
  try {
    return { locked: false, usernames: passwordManager.getSitePasswords(o).map((p) => p.username).filter(Boolean) };
  } catch { return { locked: false, usernames: [] }; }
});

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
  if (!isTrustedShellSender(e)) return { error: 'forbidden' };
  return { password: passwordManager.generateSecurePassword(length || 16) };
});

// Clear all passwords (with confirmation)
ipcMain.handle('browser:passwords-clear', async (e) => {
  if (!isTrustedShellSender(e)) return { success: false, error: 'forbidden' };
  if (!isPasswordsUnlocked()) return { success: false, error: 'locked' };
  const isEn = get('lang') === 'en';
  const result = await dialog.showMessageBox({
    type: 'warning',
    title: isEn ? 'Clear passwords' : 'Очистить пароли',
    message: isEn ? 'Delete all saved passwords?' : 'Удалить все сохранённые пароли?',
    buttons: isEn ? ['Delete all', 'Cancel'] : ['Удалить всё', 'Отмена'],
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
  if (hasMasterPassword() && !isPasswordsUnlocked()) return { ok: false, error: 'locked' };
  return { ok: setMasterPassword(password) };
});
ipcMain.handle('browser:password-master-clear', (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  return clearMasterPassword() ? { ok: true } : { ok: false, error: 'locked' };
});
let _pwFailures = 0;
let _pwLockUntil = 0;
ipcMain.handle('browser:password-unlock', (e, { password } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  if (Date.now() < _pwLockUntil) {
    return { ok: false, error: 'locked-out', retryAfterMs: _pwLockUntil - Date.now() };
  }
  const ok = unlockPasswords(password);
  if (ok) {
    _pwFailures = 0;
    _pwLockUntil = 0;
  } else {
    _pwFailures++;
    if (_pwFailures >= 5) _pwLockUntil = Date.now() + Math.min(60000, 1000 * Math.pow(2, _pwFailures - 5));
  }
  return { ok, attemptsLeft: Math.max(0, 5 - _pwFailures) };
});
ipcMain.handle('browser:password-lock', (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  lockPasswords(); return { ok: true };
});
ipcMain.handle('browser:password-lock-status', (e) => {
  if (!isTrustedShellSender(e)) return { hasMasterPassword: false, unlocked: false };
  return { hasMasterPassword: hasMasterPassword(), unlocked: isPasswordsUnlocked() };
});

// --- Кошелёк: защищённые заметки (шифруются тем же ключом, master-гейт) ---
ipcMain.handle('browser:notes-list', (e) => {
  if (!isTrustedShellSender(e) || !isPasswordsUnlocked()) return [];
  return noteManager.listNotes();
});
ipcMain.handle('browser:note-get', (e, { id } = {}) => {
  if (!isTrustedShellSender(e)) return { success: false, error: 'forbidden' };
  if (!isPasswordsUnlocked()) return { success: false, error: 'locked' };
  const content = noteManager.getNote(id);
  return { success: content !== null, content: content || '' };
});
ipcMain.handle('browser:note-set', (e, { id, title, content } = {}) => {
  if (!isTrustedShellSender(e)) return { success: false, error: 'forbidden' };
  if (!isPasswordsUnlocked()) return { success: false, error: 'locked' };
  return noteManager.setNote(id || null, title, content);
});
ipcMain.handle('browser:note-delete', (e, { id } = {}) => {
  if (!isTrustedShellSender(e)) return { success: false, error: 'forbidden' };
  if (!isPasswordsUnlocked()) return { success: false, error: 'locked' };
  noteManager.deleteNote(id);
  return { success: true };
});

// --- Кошелёк: TOTP-секреты ---
ipcMain.handle('browser:otp-list', (e) => {
  if (!isTrustedShellSender(e) || !isPasswordsUnlocked()) return [];
  return otpManager.list();
});
ipcMain.handle('browser:otp-set', (e, { id, issuer, account, secret } = {}) => {
  if (!isTrustedShellSender(e)) return { success: false, error: 'forbidden' };
  if (!isPasswordsUnlocked()) return { success: false, error: 'locked' };
  return otpManager.set(id || null, issuer, account, secret);
});
ipcMain.handle('browser:otp-delete', (e, { id } = {}) => {
  if (!isTrustedShellSender(e)) return { success: false, error: 'forbidden' };
  if (!isPasswordsUnlocked()) return { success: false, error: 'locked' };
  otpManager.delete(id);
  return { success: true };
});

// Проверка сохранённых паролей на утечки (Have I Been Pwned, k-anonymity:
// наружу уходит только первые 5 символов SHA-1).
ipcMain.handle('browser:password-breach-check', async (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  if (!isPasswordsUnlocked()) return { ok: false, error: 'locked' };
  const crypto = require('node:crypto');
  const cache = new Map();
  const findings = [];
  let checked = 0;
  for (const entry of passwordManager.data) {
    let pwd = null;
    try { pwd = decryptValue(entry.encrypted); } catch { pwd = null; }
    if (!pwd) continue;
    checked++;
    const hash = crypto.createHash('sha1').update(pwd).digest('hex').toUpperCase();
    const prefix = hash.slice(0, 5);
    const suffix = hash.slice(5);
    let body = cache.get(prefix);
    if (body === undefined) {
      try {
        const res = await net.fetch('https://api.pwnedpasswords.com/range/' + prefix, { headers: { 'Add-Padding': 'true' } });
        body = res && res.ok ? await res.text() : '';
      } catch { body = ''; }
      cache.set(prefix, body);
    }
    const line = body.split(/\r?\n/).find((l) => l.toUpperCase().startsWith(suffix));
    if (line) {
      const count = parseInt(line.split(':')[1], 10) || 0;
      if (count > 0) findings.push({ origin: entry.origin, username: entry.username, count });
    }
  }
  return { ok: true, checked, findings };
});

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
  const isEn = get('lang') === 'en';
  const result = await dialog.showMessageBox({
    type: 'warning',
    title: isEn ? 'Clear history' : 'Очистить историю',
    message: isEn ? 'Delete all browsing history?' : 'Удалить всю историю браузера?',
    buttons: isEn ? ['Delete all', 'Cancel'] : ['Удалить всё', 'Отмена'],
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
  const res = bookmarks.addBookmark(url, title, folderId || 'root');
  broadcastToShells('bookmarks:changed');
  return res;
});

// Create bookmark folder
ipcMain.handle('browser:bookmarks-create-folder', (e, { name, parentId }) => {
  const res = bookmarks.createFolder(name, parentId || 'root');
  broadcastToShells('bookmarks:changed');
  return res;
});

// Remove bookmark/folder
ipcMain.handle('browser:bookmarks-remove', (e, { id }) => {
  bookmarks.removeBookmark(id);
  broadcastToShells('bookmarks:changed');
  return { success: true };
});

// Move bookmark to folder
ipcMain.handle('browser:bookmarks-move', (e, { id, folderId }) => {
  const res = { success: bookmarks.moveToFolder(id, folderId) };
  broadcastToShells('bookmarks:changed');
  return res;
});

// --- Список чтения («прочитать позже») ---
ipcMain.handle('browser:reading-list', (e) => {
  if (!isTrustedShellSender(e)) return [];
  return readingList.list();
});

ipcMain.handle('browser:reading-toggle', (e, { url, title } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  if (typeof url !== 'string' || !url) return { ok: false, error: 'bad-url' };
  return readingList.toggle(url, typeof title === 'string' ? title : '');
});

ipcMain.handle('browser:reading-remove', (e, { id } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  return { ok: typeof id === 'string' ? readingList.remove(id) : false };
});

ipcMain.handle('browser:reading-clear', (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  readingList.clear();
  return { ok: true };
});

// Toggle folder expanded
ipcMain.handle('browser:bookmarks-toggle', (e, { id }) => {
  bookmarks.toggleFolder(id);
  broadcastToShells('bookmarks:changed');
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

// Удаление куки/хранилищ конкретного сайта (Информация о сайте → Очистить данные).
ipcMain.handle('browser:clear-site-data', async (e, { origin, silent } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const o = normalizeOrigin(origin);
  if (!o) return { ok: false, error: 'bad-origin' };
  const isEn = get('lang') === 'en';
  // silent: автоматическая очистка по настройке «Забыть сайт» — без диалога.
  if (!silent) {
    const res = await dialog.showMessageBox({
      type: 'warning',
      title: isEn ? 'Clear site data' : 'Очистить данные сайта',
      message: isEn ? `Clear cookies and storage for ${o}?` : `Удалить куки и хранилища для ${o}?`,
      buttons: isEn ? ['Clear', 'Cancel'] : ['Очистить', 'Отмена'],
      defaultId: 1,
      cancelId: 1,
    });
    if (res.response !== 0) return { ok: false, canceled: true };
  }
  try {
    const ses = session.fromPartition(profiles.partitionFor(ACTIVE_PROFILE.id));
    await ses.clearStorageData({
      origin: o,
      storages: ['cookies', 'localstorage', 'sessionstorage', 'indexdb', 'cachestorage', 'serviceworkers', 'shadercache'],
    });
    await ses.clearCache();
    return { ok: true, origin: o };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'clear-failed' };
  }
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

// Выбор пользовательской папки загрузок.
ipcMain.handle('browser:choose-download-dir', async (e) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  try {
    const win = BrowserWindow.fromWebContents(e.sender);
    const opts = {
      properties: ['openDirectory', 'createDirectory'],
      title: get('lang') === 'en' ? 'Download folder' : 'Папка загрузок',
    };
    const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
    if (res.canceled || !res.filePaths.length) return { ok: false, canceled: true };
    return { ok: true, path: res.filePaths[0] };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'dialog-error' };
  }
});

ipcMain.handle('browser:open-download-dir', async (e, { dir } = {}) => {
  if (!isTrustedShellSender(e)) return { ok: false, error: 'forbidden' };
  const target = String(dir || get('downloadDir') || app.getPath('downloads'));
  try { await shell.openPath(target); return { ok: true }; } catch (err) { return { ok: false, error: err && err.message }; }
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
  if (!isPasswordsUnlocked()) return null;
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
