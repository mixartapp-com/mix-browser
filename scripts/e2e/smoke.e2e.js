// E2E smoke для оболочки MIX Browser.
// Запуск: npm run e2e   (поднимает Electron с реальным index.html/preload)
const { app, BrowserWindow, ipcMain, session, WebContentsView } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const http = require('node:http');
const { registerWcvIpc } = require('../wcv-tabs');

const ROOT = path.join(__dirname, '..', '..');
app.disableHardwareAcceleration();

// Тот же TabManager, что в main.js, для проверки WCV-пути.
registerWcvIpc({
  ipcMain, BrowserWindow, session, WebContentsView,
  isTrustedShellSender: () => true,
  configureSession: () => {},
  getPartition: () => 'persist:e2e',
});

const results = [];
function record(name, pass, details) {
  results.push({ name, pass: !!pass });
  console.log((pass ? 'PASS' : 'FAIL') + ' ' + name + (details !== undefined ? ' ' + JSON.stringify(details) : ''));
}

// --- Заглушки IPC (тот же контракт, что у main.js) ---
const noop = () => ({ ok: true });
ipcMain.handle('browser:get-config', () => ({
  homepage: 'about:blank',
  startPageUrl: 'about:blank',
  searchServerUrl: 'https://suruuk.ru',
  profilePartition: 'persist:e2e',
  profile: { id: 'default', name: 'E2E', color: '#14b8a6' },
  restoreSession: false, firstRun: false, adBlockEnabled: false, trackerBlockEnabled: false,
  stripTrackingParams: false, memorySaver: false, theme: 'dark', lang: 'ru',
  showBookmarksBar: false, verticalTabs: false, newTabMode: 'home', useWebContentsView: true,
  searchSuggest: false, extensions: [], domain: { enabled: false, url: '' }, platform: 'win32',
  dnsOverHttps: 'none', noCookies: false, dnt: true, anonymizeIP: true,
}));
let lastSetConfig = null;
ipcMain.handle('browser:set-config', (e, cfg) => { lastSetConfig = cfg; return { ok: true }; });
ipcMain.handle('browser:session-get', () => ({ tabs: [] }));
ipcMain.handle('browser:session-save', noop);
ipcMain.handle('browser:history-add', noop);
ipcMain.handle('browser:search-history-get', () => []);
ipcMain.handle('browser:bookmarks-list', () => []);
ipcMain.handle('browser:bookmarks-search', () => []);
ipcMain.handle('browser:extensions-list', () => []);
ipcMain.handle('browser:profiles-list', () => ({ active: 'default', current: 'default', profiles: [{ id: 'default', name: 'E2E', color: '#14b8a6' }] }));
ipcMain.handle('browser:permission-list', () => ({ permissions: {} }));
ipcMain.handle('browser:app-version', () => ({ version: 'e2e', isPackaged: false }));
ipcMain.handle('browser:tor-status', () => ({ available: false, enabled: false, proxy: '' }));
ipcMain.handle('browser:titlebar-overlay', noop);
ipcMain.handle('browser:log-error', noop);
// Щит: заглушка с тем же контрактом, что у main (логика фильтров — в unit-тестах).
const shieldsStubState = {};
ipcMain.handle('shields:get', () => ({
  origin: 'https://e2e.test',
  effective: { adBlock: true, trackerBlock: true, scripts: true, fingerprint: true, httpsUpgrade: true, aggressive: false, cookieMode: 'block3p', cookieModeSite: 'default' },
  counts: { ads: 3, trackers: 2, cookies: 1, scripts: 0, byHost: { 'ads.e2e.test': 2, 'trk.e2e.test': 1 } },
  site: { ...shieldsStubState },
}));
ipcMain.handle('shields:set', (e, { origin, key, value } = {}) => {
  shieldsStubState[key] = value;
  return { ok: true, origin, site: { ...shieldsStubState }, effective: {} };
});
ipcMain.handle('shields:reset-site', () => { for (const k of Object.keys(shieldsStubState)) delete shieldsStubState[k]; return { ok: true, site: {} }; });
ipcMain.handle('shields:update-lists', () => ({ ok: true, sizes: {} }));
ipcMain.handle('browser:extensions-update-all', () => ({ ok: true, checked: 2, updated: [{ name: 'Ext', from: '1.0', to: '1.1' }], upToDate: 1, skipped: 0, errors: [] }));
ipcMain.handle('browser:autofill-match', () => ({ locked: false, usernames: ['user@e2e.test'] }));
ipcMain.handle('browser:translate', () => ({ ok: true, translations: ['Hello world'], provider: 'mymemory' }));
ipcMain.handle('browser:password-get', () => ({ success: true, password: 'secret123' }));
let lastShotSave = null;
ipcMain.handle('browser:save-screenshot', (e, { dataUrl, copyOnly } = {}) => {
  lastShotSave = { len: String(dataUrl || '').length, copyOnly: !!copyOnly };
  return { ok: true, fileName: 'e2e.png' };
});
ipcMain.handle('browser:analytics', () => ({
  search: { totalSearches: 42, uniqueQueries: 10, emptyResultsCount: 3, lastUpdated: Date.now() },
  topQueries: [{ query: 'кот', count: 5 }, { query: 'пёс', count: 2 }],
  emptyTop: [{ query: 'нет', count: 2 }],
  browser: { history: 100, bookmarks: 7, downloads: 1, blocked: { ads: 10, trackers: 5, cookies: 2, scripts: 1 } },
}));
let privacyResetCalled = 0;
ipcMain.handle('browser:privacy-totals', () => ({
  ads: 7, trackers: 5, cookies: 1, scripts: 2, savedBytes: 2 * 1024 * 1024, savedMs: 600000,
  byHost: { 'ads.e2e.test': 4, 'trk.e2e.test': 2 },
  perDay: { [require('../privacy-stats').dayKey()]: { ads: 2, trackers: 1 } },
}));
ipcMain.handle('browser:privacy-reset', () => { privacyResetCalled++; return { ok: true }; });
let playlistStub = [{ id: 'p1', url: 'https://cdn.e2e.test/v.mp4', title: 'E2E Clip', kind: 'video', addedAt: 1 }];
ipcMain.handle('browser:playlist-list', () => playlistStub);
ipcMain.handle('browser:playlist-add', (e, item) => {
  const it = { id: 'p-' + (item && item.title), url: item.url, title: item.title, kind: item.kind, addedAt: 2 };
  playlistStub = [it].concat(playlistStub);
  return { ok: true, item: it, list: playlistStub };
});
ipcMain.handle('browser:playlist-remove', (e, { id } = {}) => { playlistStub = playlistStub.filter((x) => x.id !== id); return { ok: true, list: playlistStub }; });
ipcMain.handle('browser:playlist-clear', () => { playlistStub = []; return { ok: true, list: [] }; });
ipcMain.handle('browser:import-browsers-scan', () => ({ ok: true, sources: [
  { id: 'chrome:Default', name: 'Google Chrome', bookmarks: true, history: true },
  { id: 'firefox:x', name: 'Firefox (x)', bookmarks: true, history: false },
] }));
ipcMain.handle('browser:import-browsers-apply', () => ({ ok: true, added: { bookmarks: 3, history: 2 } }));
ipcMain.handle('browser:address-list', () => [{ id: 'a1', label: 'Дом', city: 'Москва', street: 'Ленина 1', zip: '101000', country: 'Россия' }]);
ipcMain.handle('browser:address-set', () => ({ ok: true, id: 'a1', list: [] }));
ipcMain.handle('browser:address-delete', () => ({ ok: true, list: [] }));
let clearSiteCalls = [];
ipcMain.handle('browser:clear-site-data', (e, { origin, silent } = {}) => { clearSiteCalls.push({ origin, silent: !!silent }); return { ok: true }; });
ipcMain.handle('browser:auto-sync-now', () => ({ ok: true, added: { bookmarks: 2, history: 3, searchHistory: 1 }, conflicts: { bookmarks: 0, history: 0, searchHistory: 0 }, encrypted: false, at: Date.now(), trigger: 'manual' }));
ipcMain.handle('browser:auto-sync-status', () => ({ ok: null }));
ipcMain.handle('browser:process-metrics', (e, { ids } = {}) => ({
  byId: Object.fromEntries((ids || []).map((id) => [id, { pid: id, type: 'Tab', cpu: 1.5, memoryMB: 100 }])),
  total: { cpu: 3, memoryMB: 200, processes: 2 },
}));
ipcMain.handle('browser:favicon', () => ({ ok: false }));
ipcMain.handle('browser:save-window-state', noop);

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false, x: -20000, y: -20000, width: 1280, height: 850,
    webPreferences: {
      preload: path.join(ROOT, 'preload.js'),
      contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: true,
    },
  });
  win.setPosition(-20000, -20000);
  win.show(); // гостевые webview инициализируются только в показанном окне

  const cspViolations = [];
  win.webContents.on('console-message', (e, level, message, line, sourceId) => {
    if (/Content Security Policy|Refused to/i.test(String(message || ''))) {
      cspViolations.push({ message: String(message).slice(0, 120), sourceId: String(sourceId || ''), line });
    }
  });

  try {
    await win.loadFile(path.join(ROOT, 'index.html'));
    await new Promise((r) => setTimeout(r, 700));
    const js = (code) => win.webContents.executeJavaScript(code);

    record('shell loaded', await js(`typeof newTab === 'function' && !!window.MIX_I18N && typeof window.mixTabActions === 'object'`));
    record('no inline handlers left', await js(`document.querySelectorAll('[onclick],[onload],[onerror]').length === 0`));

    record('i18n en/ru', await js(`(function(){
      var before = document.title;
      MIX_I18N.apply('en');
      var en = document.title;
      MIX_I18N.apply('ru');
      return en !== before && document.title === before;
    })()`));

    record('app menu opens and backdrop closes', await js(`(function(){
      document.getElementById('btnAppMenu').click();
      var opened = document.getElementById('appMenu').classList.contains('open');
      document.getElementById('appMenuBackdrop').click();
      return opened && !document.getElementById('appMenu').classList.contains('open');
    })()`));

    record('sidebar rail opens panels', await js(`(async function(){
      var rail = document.getElementById('sidebarRail');
      var btn = rail.querySelector('.rail-btn[data-rail="history"]');
      btn.click();
      await new Promise(function(r){ setTimeout(r, 60); });
      var panel = document.getElementById('historyPanel');
      var opened = panel.classList.contains('open') && btn.classList.contains('active');
      panel.querySelector('.panel-close').click();
      await new Promise(function(r){ setTimeout(r, 60); });
      var closed = !panel.classList.contains('open') && !btn.classList.contains('active');
      var shown = !rail.hidden && document.body.classList.contains('has-sidebar');
      document.getElementById('railCollapse').click();
      await new Promise(function(r){ setTimeout(r, 60); });
      var hidden = rail.hidden && !document.body.classList.contains('has-sidebar');
      config.showSidebar = true;
      applySidebar(true);
      return { opened: opened, closed: closed, shown: shown, hidden: hidden };
    })()`).then((r) => r.opened && r.closed && r.shown && r.hidden));

    record('settings page navigation', await js(`(function(){
      elModal.classList.add('open');
      var count = document.querySelectorAll('#settingsNav [data-settings-target]').length;
      document.getElementById('btnCloseSettingsTop').click();
      return count === 13 && !elModal.classList.contains('open');
    })()`));

    const tabSearch = await js(`(function(){
      tabs.push({ id:'e1', title:'A', url:'https://a.example', webview: document.createElement('div'), zoom:1, lastActiveAt: Date.now() });
      tabs.push({ id:'e2', title:'B', url:'https://b.example', webview: document.createElement('div'), zoom:1, lastActiveAt: Date.now() });
      openTabSearch();
      var n = document.querySelectorAll('#tabSearchList .ts-item').length;
      var open = document.getElementById('tabSearch').classList.contains('open');
      closeTabSearch();
      return { n, open, tabs: tabs.length };
    })()`);
    record('tab search palette', tabSearch.n === tabSearch.tabs && tabSearch.tabs >= 3, tabSearch);

    const split = await js(`(function(){
      activeTabId = 'e1';
      openSplitView('e2');
      var a = tabs.find(function(t){ return t.id === 'e1'; });
      var b = tabs.find(function(t){ return t.id === 'e2'; });
      var out = { split: splitTabId, w1: a.webview.style.width, w2: b.webview.style.width };
      closeSplitView();
      return out;
    })()`);
    record('split view halves', !!split.w1 && split.w1 === split.w2, split);

    record('workspace save', await js(`(async function(){
      localStorage.removeItem('mix.sessions.v1');
      var ok = await saveWorkspace('E2E');
      var n = loadSavedSessions().length;
      localStorage.removeItem('mix.sessions.v1');
      return ok && n === 1;
    })()`));

    const page = await js(`(async function(){
      var id = await newTab('data:text/html,<title>E2E</title><h1>hello</h1>');
      await new Promise(function(r){ setTimeout(r, 2500); });
      var t = tabs.find(function(x){ return x.id === id; });
      var rect = t.webview.getBoundingClientRect();
      var guest = await t.webview.executeJavaScript('innerHeight').catch(function(){ return -1; });
      return { title: t.webview.getTitle(), rectH: Math.round(rect.height), guestH: guest };
    })()`);
    // Допуск ±4px: layoutWebviews намеренно ставит height-2 на кадр (resize-событие гостю).
    record('real webview loads and fills height', page.title === 'E2E' && Math.abs(page.guestH - page.rectH) <= 4, page);

    // Electron's webview internals set an inline style on the shadow iframe when it is
    // attached (app.js appendChild line); that single violation is known and worked around
    // via CSSOM. Everything else must be clean.
    const attachLine = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8').split('\n').findIndex((l) => l.includes('elWrap.appendChild(wv)')) + 1;
    const unexpected = cspViolations.filter((v) => !(v.sourceId.endsWith('/app.js') && v.line === attachLine));
    record('no unexpected CSP violations', unexpected.length === 0, unexpected.slice(0, 2));

    // Passkeys: полный цикл create() через виртуальный аутентификатор (CDP).
    const server = http.createServer((req, res) => {
      res.setHeader('content-type', 'text/html; charset=utf-8');
      res.end('<!doctype html><html><body><h1>webauthn</h1></body></html>');
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const authWin = new BrowserWindow({ show: false, x: -20000, y: -20000, width: 800, height: 600 });
    authWin.show();
    await authWin.loadURL('http://localhost:' + server.address().port + '/');
    let webauthn = null;
    try {
      authWin.webContents.debugger.attach('1.3');
      await authWin.webContents.debugger.sendCommand('WebAuthn.enable');
      const { authenticatorId } = await authWin.webContents.debugger.sendCommand('WebAuthn.addVirtualAuthenticator', {
        options: {
          protocol: 'ctap2', transport: 'internal', hasResidentKey: true,
          hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true,
        },
      });
      webauthn = await authWin.webContents.executeJavaScript(`(async function(){
        try {
          const cred = await navigator.credentials.create({ publicKey: {
            challenge: new Uint8Array([1,2,3,4]),
            rp: { name: 'MIX Test', id: 'localhost' },
            user: { id: new Uint8Array([5,6,7]), name: 'test@example.com', displayName: 'Test' },
            pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
            authenticatorSelection: { userVerification: 'preferred' },
            timeout: 10000
          }});
          return { ok: true, type: cred.type, id: !!cred.id };
        } catch (e) { return { ok: false, error: e.name + ': ' + e.message }; }
      })()`);
      await authWin.webContents.debugger.sendCommand('WebAuthn.removeVirtualAuthenticator', { authenticatorId });
      authWin.webContents.debugger.detach();
    } catch (e) {
      webauthn = { ok: false, error: 'cdp: ' + e.message };
    }
    authWin.destroy();
    server.closeAllConnections && server.closeAllConnections();
    await new Promise((r) => server.close(r));
    record('passkey creation (virtual authenticator)', webauthn && webauthn.ok === true, webauthn);

    // WebContentsView-путь под флагом (отдельные executeJavaScript-вызовы,
    // как в реальном использовании, а не одна длинная операция).
    await js(`(function(){ window.__wcvSeen = []; mixApi.wcv.onEvent(function (p) { window.__wcvSeen.push(p && p.event); }); config.useWebContentsView = true; })()`);
    const wcvTabId = await js("newTab('data:text/html,<title>WCV</title><h1>wcv</h1>')");
    await new Promise((r) => setTimeout(r, 2500));
    const wcv = await js(`(function(){
      var t = tabs.find(function (x) { return x.id === '${wcvTabId}'; });
      if (!t) return { error: 'no tab' };
      var rect = t.webview.getBoundingClientRect();
      return { title: t.webview.getTitle(), url: t.webview.dataset.url, seen: window.__wcvSeen, rectH: Math.round(rect.height), wcId: !!t.webview.getWebContentsId() };
    })()`);
    const wcvGuestH = await js(`(function(){
      var t = tabs.find(function (x) { return x.id === '${wcvTabId}'; });
      return t.webview.executeJavaScript('innerHeight').catch(function () { return -1; });
    })()`);
    // Пустое состояние (.empty с кнопкой домашней страницы) не должно
    // показываться при загруженной вкладке — только без вкладок вообще.
    const emptyHidden = await js(`(function(){ var el = document.querySelector('.empty'); return el ? el.hidden === true : null; })()`);
    record('empty state hidden while tab loaded', emptyHidden === true, { emptyHidden });
    // Реальный кадр превью вкладки: сначала активная, затем та же скрытая
    // (после переключения на другую) — wcv:capture должен снять обе.
    const shotActive = await js(`(async function(){ var t = tabs.find(function(x){return x.id==='${wcvTabId}';}); var d = await captureTabPreview(t); return d ? d.slice(0,15) : ''; })()`);
    record('tab preview capture (active tab)', shotActive === 'data:image/png;', { shotActive });
    const shotInactive = await js(`(async function(){ var other = await newTab('data:text/html,<title>OTHER</title>other'); await new Promise(function(r){setTimeout(r,1200);}); var t = tabs.find(function(x){return x.id==='${wcvTabId}';}); var d = t ? await captureTabPreview(t) : ''; closeTab(other); return d ? d.slice(0,15) : ''; })()`);
    record('tab preview capture (inactive tab)', shotInactive === 'data:image/png;', { shotInactive });
    // Контейнеры: localStorage изолирован между контейнерной и обычной вкладкой.
    const contServer = http.createServer((req, res) => { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end('<!doctype html><title>STOR</title>stor'); });
    await new Promise((r) => contServer.listen(0, '127.0.0.1', r));
    const contUrl = 'http://127.0.0.1:' + contServer.address().port + '/';
    const contResult = await js(`(async function(){
      config.containers = [{ id: 'c-work', name: 'Work', color: '#3b82f6' }];
      var a = await newTab('${contUrl}', false, false, 'c-work');
      var ta = tabs.find(function(x){ return x.id === a; });
      await new Promise(function(r){ setTimeout(r, 1800); });
      await ta.webview.executeJavaScript("localStorage.setItem('mix-cont','yes')");
      var b = await newTab('${contUrl}');
      await new Promise(function(r){ setTimeout(r, 1800); });
      var tb = tabs.find(function(x){ return x.id === b; });
      var inB = await tb.webview.executeJavaScript("localStorage.getItem('mix-cont')");
      var inA = await ta.webview.executeJavaScript("localStorage.getItem('mix-cont')");
      var res = { inA: inA, inB: inB, contOfA: ta.containerId || null, contOfB: tb.containerId || null };
      closeTab(a); closeTab(b); config.containers = [];
      return res;
    })()`);
    record('containers isolate storage', contResult && contResult.inA === 'yes' && contResult.inB === null && contResult.contOfA === 'c-work' && contResult.contOfB === null, contResult);
    // Tor-вкладка: изолированная партиция persist:mix-tor и бейдж на вкладке.
    const torTab = await js(`(async function(){
      var id = await newTab('${contUrl}', false, false, null, 'tor');
      await new Promise(function(r){ setTimeout(r, 1200); });
      var t = tabs.find(function(x){ return x.id === id; });
      var el = document.querySelector('.tab[data-tab-id="' + id + '"]');
      var res = { proxyMode: t.proxyMode, badge: !!(el && el.querySelector('.tor-badge')), containerId: t.containerId || null };
      closeTab(id);
      return res;
    })()`);
    record('tor tab: isolated session and badge', torTab && torTab.proxyMode === 'tor' && torTab.badge === true && torTab.containerId === null, torTab);
    // Прокси-вкладка: своя партиция persist:mix-proxy-custom и бейдж.
    const proxyTab = await js(`(async function(){
      var id = await newTab('data:text/html,<title>PX</title>px', false, false, null, 'custom');
      await new Promise(function(r){ setTimeout(r, 800); });
      var t = tabs.find(function(x){ return x.id === id; });
      var el = document.querySelector('.tab[data-tab-id="' + id + '"]');
      var res = { proxyMode: t.proxyMode, badge: !!(el && el.querySelector('.tor-badge')) };
      closeTab(id);
      return res;
    })()`);
    record('custom proxy tab: isolated session and badge', proxyTab && proxyTab.proxyMode === 'custom' && proxyTab.badge === true, proxyTab);
    // .onion из обычной вкладки открывается новой Tor-вкладкой, текущая не меняется.
    const onionTab = await js(`(async function(){
      var plain = await newTab('${contUrl}');
      await new Promise(function(r){ setTimeout(r, 800); });
      var before = tabs.length;
      navigateTo('http://test.onion/');
      await new Promise(function(r){ setTimeout(r, 1200); });
      var added = tabs.filter(function(t){ return t.id !== plain && t.proxyMode === 'tor'; });
      var plainUrl = (tabs.find(function(t){ return t.id === plain; }) || {}).url || '';
      var res = { created: added.length, torUrl: added[0] ? added[0].url : '', plainChanged: /onion/.test(plainUrl), grew: tabs.length > before };
      added.forEach(function(t){ closeTab(t.id); });
      closeTab(plain);
      hidePageError(null);
      return res;
    })()`);
    record('onion url opens in tor tab', onionTab && onionTab.created === 1 && /\.onion/.test(onionTab.torUrl) && !onionTab.plainChanged, onionTab);
    // Аннотировать PDF: кадр вкладки попадает в редактор скриншотов.
    const pdfAnnot = await js(`(async function(){
      var id = await newTab('${contUrl}');
      await new Promise(function(r){ setTimeout(r, 1500); });
      var t = tabs.find(function(x){ return x.id === id; });
      t.pdfViewer = true;
      renderTabs();
      var el = document.querySelector('.tab[data-tab-id="' + id + '"]');
      el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
      window.mixTabActions.annotatePdf();
      await new Promise(function(r){ setTimeout(r, 1800); });
      var open = document.getElementById('shotEditorModal').classList.contains('open');
      var w = document.getElementById('seCanvas').width;
      window.mixShotEditor.close();
      closeTab(id);
      return { open: open, width: w };
    })()`);
    record('pdf annotate opens editor with page capture', pdfAnnot && pdfAnnot.open === true && pdfAnnot.width > 0, pdfAnnot);
    contServer.closeAllConnections && contServer.closeAllConnections();
    await new Promise((r) => contServer.close(r));
    // Настройки: добавление контейнеров через UI черновика.
    const contUi = await js(`(async function(){
      elModal.classList.add('open');
      renderConfig();
      document.getElementById('cfgContainerName').value = 'Тест';
      document.getElementById('btnAddContainer').click();
      document.getElementById('cfgContainerName').value = 'Вторая';
      document.getElementById('btnAddContainer').click();
      var n = containersDraft.length;
      var names = containersDraft.map(function(c){ return c.name; }).join(',');
      containersDraft = [];
      elModal.classList.remove('open');
      return { n: n, names: names };
    })()`);
    record('settings: add containers to draft', contUi && contUi.n === 2 && contUi.names === 'Тест,Вторая', contUi);
    // Щит: панель показывает счётчики, бейдж, тумблеры сохраняют посайтовое решение.
    const shServer = http.createServer((req, res) => { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end('<!doctype html><title>SH</title>sh'); });
    await new Promise((r) => shServer.listen(0, '127.0.0.1', r));
    const shUrl = 'http://127.0.0.1:' + shServer.address().port + '/';
    const shieldsUi = await js(`(async function(){
      var id = await newTab('${shUrl}');
      await new Promise(function(r){ setTimeout(r, 1500); });
      openShieldsPanel();
      await new Promise(function(r){ setTimeout(r, 400); });
      var counts = (document.getElementById('shieldsCounts') || {}).textContent || '';
      var hostsText = (document.getElementById('shieldsHosts') || {}).textContent || '';
      var badge = { hidden: document.getElementById('shieldsCount').hidden, text: document.getElementById('shieldsCount').textContent };
      document.getElementById('shAdBlock').checked = false;
      document.getElementById('shAdBlock').dispatchEvent(new Event('change'));
      document.getElementById('shCookieMode').value = 'blockall';
      document.getElementById('shCookieMode').dispatchEvent(new Event('change'));
      document.getElementById('shAggressive').checked = true;
      document.getElementById('shAggressive').dispatchEvent(new Event('change'));
      await new Promise(function(r){ setTimeout(r, 300); });
      var origin = new URL(tabs.find(function(x){return x.id===id;}).url).origin;
      var entry = (config.shields && config.shields[origin]) || {};
      closeShieldsPanel();
      closeTab(id);
      return { counts: counts, hostsText: hostsText, badge: badge, adBlock: entry.adBlock, cookieMode: entry.cookieMode, aggressive: entry.aggressive, origin: origin };
    })()`);
    record('shields panel: counts, hosts, badge, per-site toggles',
      shieldsUi && /реклама: 3/.test(shieldsUi.counts) && /ads\.e2e\.test ×2/.test(shieldsUi.hostsText || '') && shieldsUi.badge.text === '6'
      && shieldsUi.adBlock === false && shieldsUi.cookieMode === 'blockall' && shieldsUi.aggressive === true,
      shieldsUi);
    // Пикер элемента: селектор для #address и вложенного элемента.
    const pickerSel = await js(`(function(){
      if (!window.mixPicker) return { api: false };
      return {
        api: true,
        byId: window.mixPicker.selectorFor(document.getElementById('address')),
        nested: window.mixPicker.selectorFor(document.querySelector('.empty h2')),
      };
    })()`);
    record('element picker selector', pickerSel && pickerSel.byId === '#address'
      && /#webviewWrap/.test(pickerSel.nested || '') && /h2$/.test(pickerSel.nested || ''), pickerSel);
    // Пользовательские фильтры: сохраняются через настройки в main.
    await js(`(async function(){
      elModal.classList.add('open');
      renderConfig();
      document.getElementById('cfgUserFilters').value = '||e2e-ads.test^';
      await saveSettings();
    })()`);
    record('settings: user filters saved', !!(lastSetConfig && lastSetConfig.userFilters === '||e2e-ads.test^'), { uf: lastSetConfig && lastSetConfig.userFilters });
    // Пресет защиты от отпечатка: значение селектора уходит в main.
    await js(`(async function(){
      elModal.classList.add('open');
      renderConfig();
      document.getElementById('cfgFingerprintProtection').value = 'strict';
      await saveSettings();
    })()`);
    record('settings: fingerprint preset saved', !!(lastSetConfig && lastSetConfig.fingerprintProtection === 'strict'), { fp: lastSetConfig && lastSetConfig.fingerprintProtection });
    // Поисковые движки: сборка URL по выбранному движку и сохранение настроек.
    const engineUrls = await js(`(function(){
      var mix = buildSearchUrl('a b');
      config.defaultSearchEngine = 'google';
      var google = buildSearchUrl('a b');
      config.defaultSearchEngine = 'mix';
      return { mix: mix, google: google };
    })()`);
    record('search engine builds urls', /\/\?q=a%20b$/.test(engineUrls.mix || '') && engineUrls.google === 'https://www.google.com/search?q=a%20b', engineUrls);
    await js(`(async function(){
      elModal.classList.add('open');
      renderConfig();
      document.getElementById('cfgDefaultSearchEngine').value = 'ddg';
      document.getElementById('cfgCustomEngineName').value = 'E2E Engine';
      document.getElementById('cfgCustomEngineTemplate').value = 'https://e2e.test/?q={query}';
      document.getElementById('btnAddSearchEngine').click();
      await saveSettings();
    })()`);
    record('settings: search engines saved', !!(lastSetConfig && lastSetConfig.defaultSearchEngine === 'ddg'
      && Array.isArray(lastSetConfig.searchEngines) && lastSetConfig.searchEngines.some((e) => e.name === 'E2E Engine')),
      { eng: lastSetConfig && lastSetConfig.defaultSearchEngine, list: lastSetConfig && (lastSetConfig.searchEngines || []).map((e) => e.id) });
    // Автозаполнение паролей: форма входа в реальной странице заполняется
    // логином/паролем из (заглушки) хранилища, временные атрибуты убраны.
    const afServer = http.createServer((req, res) => {
      res.setHeader('content-type', 'text/html; charset=utf-8');
      res.end('<!doctype html><title>LOGIN</title><form><input name="username" id="u"><input type="password" id="p"></form>');
    });
    await new Promise((r) => afServer.listen(0, '127.0.0.1', r));
    const afUrl = 'http://127.0.0.1:' + afServer.address().port + '/';
    const af = await js(`(async function(){
      var id = await newTab('${afUrl}');
      await new Promise(function(r){ setTimeout(r, 2500); });
      var t = tabs.find(function(x){ return x.id === id; });
      var vals = await t.webview.executeJavaScript("({u: document.getElementById('u').value, p: document.getElementById('p').value, left: document.querySelectorAll('[data-mix-af]').length})");
      closeTab(id);
      return vals;
    })()`);
    record('password autofill fills login form', af && af.u === 'user@e2e.test' && af.p === 'secret123' && af.left === 0, af);
    afServer.closeAllConnections && afServer.closeAllConnections();
    await new Promise((r) => afServer.close(r));
    // Именованные сессии: сохранить текущие вкладки, открыть, удалить.
    const ns = await js(`(async function(){
      elModal.classList.add('open');
      renderConfig();
      document.getElementById('cfgSessionName').value = 'Утро';
      document.getElementById('btnSaveNamedSession').click();
      await new Promise(function(r){ setTimeout(r, 400); });
      var listCount = (config.namedSessions || []).length;
      var rowText = (document.querySelector('#namedSessionsList .profile-row') || {}).textContent || '';
      var beforeIds = tabs.map(function(t){ return t.id; });
      var before = tabs.length;
      var openBtn = document.querySelector('#namedSessionsList .profile-row button');
      openBtn.click();
      await new Promise(function(r){ setTimeout(r, 2500); });
      var after = tabs.length;
      var added = tabs.filter(function(t){ return beforeIds.indexOf(t.id) === -1; });
      added.forEach(function(t){ closeTab(t.id); });
      var delBtn = document.querySelectorAll('#namedSessionsList .profile-row button')[1];
      delBtn.click();
      await new Promise(function(r){ setTimeout(r, 300); });
      var afterDel = (config.namedSessions || []).length;
      elModal.classList.remove('open');
      return { listCount: listCount, rowText: rowText, before: before, after: after, addedCount: added.length, afterDel: afterDel };
    })()`);
    record('named sessions: save, restore, delete',
      ns && ns.listCount === 1 && /Утро/.test(ns.rowText) && ns.after > ns.before && ns.afterDel === 0, ns);
    // Автообновление расширений: кнопка вызывает main и показывает сводку.
    const extUpd = await js(`(async function(){
      elModal.classList.add('open');
      renderConfig();
      document.getElementById('ieBtnUpdateExtensions').click();
      await new Promise(function(r){ setTimeout(r, 300); });
      var status = (document.getElementById('ieExtStatus') || {}).textContent || '';
      elModal.classList.remove('open');
      return status;
    })()`);
    record('extensions: update all shows summary', /обновлено: 1/.test(extUpd || '') && /актуальных: 1/.test(extUpd || ''), { status: extUpd });
    // Редактор скриншотов: открыть, добавить пометку, сохранить.
    const se = await js(`(async function(){
      var png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      window.mixShotEditor.open(png);
      await new Promise(function(r){ setTimeout(r, 400); });
      window.mixShotEditor.addShape({ tool: 'rect', a: { x: 0, y: 0 }, b: { x: 1, y: 1 }, color: '#f00' });
      var shapes = window.mixShotEditor.shapes();
      var out = window.mixShotEditor.png();
      document.getElementById('seSave').click();
      await new Promise(function(r){ setTimeout(r, 300); });
      var openAfter = document.getElementById('shotEditorModal').classList.contains('open');
      window.mixShotEditor.close();
      return { shapes: shapes, pngPrefix: out.slice(0, 15), openAfter: openAfter };
    })()`);
    record('screenshot editor: open, annotate, save',
      se && se.shapes === 1 && se.pngPrefix === 'data:image/png;' && se.openAfter === false && lastShotSave && lastShotSave.len > 100,
      { ...se, saved: lastShotSave });
    // Перевод выделенного текста из контекстного меню страницы.
    const trSel = await js(`(async function(){
      var t = tabs[0] || null;
      renderWvMenu(10, 10, { selection: 'Привет мир' }, t);
      var item = Array.prototype.find.call(document.querySelectorAll('#wvMenu .wv-menu-item'), function(d){ return /Перевести выделенное/.test(d.textContent); });
      if (!item) return { found: false };
      item.click();
      await new Promise(function(r){ setTimeout(r, 300); });
      var panel = document.getElementById('selTranslate');
      var text = document.getElementById('selTranslateText').textContent;
      document.getElementById('selTranslateClose').click();
      return { found: true, hidden: panel.hidden, text: text };
    })()`);
    record('translate selection from page menu', trSel && trSel.found && trSel.hidden === true && trSel.text === 'Hello world', trSel);
    // Аналитика: карточки, бар-чарт топ-запросов, суммарно заблокировано щитом.
    const an = await js(`(async function(){
      elModal.classList.add('open');
      renderConfig();
      await new Promise(function(r){ setTimeout(r, 400); });
      var cards = document.querySelectorAll('#anCards .an-card').length;
      var text = ((document.getElementById('anCards') || {}).textContent || '').replace(/\\s+/g, '');
      var bars = document.querySelectorAll('#anTop .an-bar').length;
      var shield18 = Array.prototype.some.call(document.querySelectorAll('#anCards .an-card'), function(c){ return c.textContent.indexOf('18') !== -1 && c.textContent.indexOf('щит') !== -1; });
      elModal.classList.remove('open');
      return { cards: cards, hasSearches: text.indexOf('42Поисков') !== -1, bars: bars, shield18: shield18 };
    })()`);
    record('analytics dashboard: cards, bars, blocked totals', an && an.cards === 7 && an.hasSearches && an.bars === 2 && an.shield18, an);
    // Отчёт о приватности: карточки, топ доменов, 14 дней, сброс.
    const pr = await js(`(async function(){
      elModal.classList.add('open');
      renderConfig();
      await new Promise(function(r){ setTimeout(r, 150); });
      var cards = {
        ads: document.getElementById('prAds').textContent,
        trackers: document.getElementById('prTrackers').textContent,
        saved: document.getElementById('prSaved').textContent,
        time: document.getElementById('prTime').textContent,
      };
      var sites = document.querySelectorAll('#prSites .pr-site').length;
      var days = document.querySelectorAll('#prDays .pr-day').length;
      document.getElementById('btnPrivacyReset').click();
      await new Promise(function(r){ setTimeout(r, 80); });
      return { cards: cards, sites: sites, days: days };
    })()`);
    record('privacy report: cards, sites, days, reset', pr.cards.ads === '7' && pr.cards.trackers === '5'
      && pr.sites === 2 && pr.days === 14 && privacyResetCalled >= 1, { ...pr, reset: privacyResetCalled });
    // Плейлист: панель, добавление, очистка.
    const pl = await js(`(async function(){
      elModal.classList.remove('open');
      await togglePlaylist();
      await new Promise(function(r){ setTimeout(r, 80); });
      var rows = document.querySelectorAll('#playlistList .playlist-item').length;
      var open = document.getElementById('playlistPanel').classList.contains('open');
      var railActive = document.querySelector('.rail-btn[data-rail="playlist"]').classList.contains('active');
      await mixApi.playlistAdd({ url: 'https://cdn.e2e.test/a.mp3', title: 'Song', kind: 'audio' });
      await renderPlaylist();
      var rows2 = document.querySelectorAll('#playlistList .playlist-item').length;
      document.getElementById('btnPlaylistClear').click();
      await new Promise(function(r){ setTimeout(r, 80); });
      var rows3 = document.querySelectorAll('#playlistList .playlist-item').length;
      closePanelById('playlistPanel');
      return { rows: rows, open: open, railActive: railActive, rows2: rows2, rows3: rows3 };
    })()`);
    record('playlist: panel, add, clear', pl.rows === 1 && pl.open && pl.rows2 === 2 && pl.rows3 === 0, pl);
    // Импорт из другого браузера: скан и применение.
    const imp = await js(`(async function(){
      window.mixOpenSettings();
      document.getElementById('btnImportScan').click();
      await new Promise(function(r){ setTimeout(r, 150); });
      var rows = document.querySelectorAll('#importSourcesList .import-source').length;
      var btn = document.querySelector('#importSourcesList .import-source button');
      if (btn) btn.click();
      await new Promise(function(r){ setTimeout(r, 150); });
      var status = document.getElementById('importBrowserStatus').textContent;
      elModal.classList.remove('open');
      return { rows: rows, status: status };
    })()`);
    record('import from another browser: scan and apply', imp.rows === 2 && /закладок 3/.test(imp.status) && /истории 2/.test(imp.status), imp);
    // Автозаполнение адреса: реальная форма в гостевой странице.
    const addrFill = await js(`(async function(){
      var html = '<form><input name="city" placeholder="Город"><input id="zip" placeholder="Индекс"><input type="password" name="pw"></form>';
      var id = await newTab('data:text/html,' + encodeURIComponent(html));
      await new Promise(function(r){ setTimeout(r, 500); });
      var t = tabs.find(function(x){ return x.id === id; });
      var n = await t.webview.executeJavaScript(MIX_ADDRESS.buildFillScript({ city: 'Москва', zip: '101000', street: 'Ленина 1' }));
      var vals = await t.webview.executeJavaScript('(function(){ return { city: document.querySelector("[name=city]").value, zip: document.getElementById("zip").value, pw: document.querySelector("[name=pw]").value }; })()');
      closeTab(id);
      return { n: n, vals: vals };
    })()`);
    record('address autofill fills a real form', addrFill.n === 2 && addrFill.vals.city === 'Москва' && addrFill.vals.zip === '101000' && addrFill.vals.pw === '', addrFill);
    const addrUi = await js(`(async function(){
      await loadAddresses();
      var rows = document.querySelectorAll('#addressesContent .password-item').length;
      var text = document.getElementById('addressesContent').textContent;
      return { rows: rows, text: text };
    })()`);
    record('address wallet list renders', addrUi.rows === 1 && /Дом/.test(addrUi.text) && /Москва/.test(addrUi.text), addrUi);
    // Мьют вкладки: кликабельный индикатор звука.
    const mute = await js(`(async function(){
      var id = await newTab('data:text/html,<title>MUTE</title>');
      await new Promise(function(r){ setTimeout(r, 400); });
      var t = tabs.find(function(x){ return x.id === id; });
      t.muted = false; t.audible = true; renderTabs();
      var badge = document.querySelector('.audio-badge[data-audio-tab="' + id + '"]');
      var before = badge ? badge.textContent : '';
      if (badge) badge.click();
      await new Promise(function(r){ setTimeout(r, 80); });
      var afterMuted = t.webview.isAudioMuted();
      var badgeAfter = document.querySelector('.audio-badge[data-audio-tab="' + id + '"]');
      closeTab(id);
      return { before: before, afterMuted: afterMuted, badgeAfter: badgeAfter ? badgeAfter.textContent : '' };
    })()`);
    record('tab mute indicator toggles', mute.before === '🔊' && mute.afterMuted === true && mute.badgeAfter === '🔇', mute);
    // «Забыть сайт»: тумблер в щите сохраняет отметку, закрытие вкладки чистит origin.
    const forgetToggle = await js(`(async function(){
      var id = await newTab('data:text/html,<title>F</title>');
      var t = tabs.find(function(x){ return x.id === id; });
      activeTabId = id;
      t.url = 'https://toggle.test/';
      var el = document.getElementById('shForget');
      el.checked = true;
      el.dispatchEvent(new Event('change'));
      await new Promise(function(r){ setTimeout(r, 60); });
      var on = !!(config.forgetSites && config.forgetSites['https://toggle.test']);
      t.url = 'https://toggle.test/';
      el.checked = false;
      el.dispatchEvent(new Event('change'));
      await new Promise(function(r){ setTimeout(r, 60); });
      var off = !(config.forgetSites && config.forgetSites['https://toggle.test']);
      closeTab(id);
      return { on: on, off: off };
    })()`);
    record('shields forget toggle saves site', forgetToggle.on && forgetToggle.off, forgetToggle);
    const forgetSrv = http.createServer((req, res) => { res.setHeader('content-type', 'text/html'); res.end('<title>FORGET</title>ok'); });
    await new Promise((r) => forgetSrv.listen(0, '127.0.0.1', r));
    const forgetOrigin = 'http://127.0.0.1:' + forgetSrv.address().port;
    clearSiteCalls = [];
    await js(`(async function(){
      config.forgetSites = { '${forgetOrigin}': true };
      var id = await newTab('${forgetOrigin}/');
      await new Promise(function(r){ setTimeout(r, 700); });
      closeTab(id);
      await new Promise(function(r){ setTimeout(r, 150); });
      config.forgetSites = {};
      return true;
    })()`);
    record('forget-site clears on tab close', clearSiteCalls.length === 1 && clearSiteCalls[0].origin === forgetOrigin && clearSiteCalls[0].silent === true, { calls: clearSiteCalls });
    try { forgetSrv.close(); } catch { /* ignore */ }
    // Публичный перевод без сервера: переключатель сохраняется в main.
    await js(`(async function(){
      elModal.classList.add('open');
      renderConfig();
      document.getElementById('cfgTranslatePublicFallback').checked = false;
      await saveSettings();
    })()`);
    record('settings: public translate fallback saved', !!(lastSetConfig && lastSetConfig.translatePublicFallback === false), { v: lastSetConfig && lastSetConfig.translatePublicFallback });
    // Фоновая синхронизация: настройки сохраняются, ручной запуск показывает статус.
    await js(`(async function(){
      elModal.classList.add('open');
      renderConfig();
      document.getElementById('cfgAutoSync').checked = true;
      document.getElementById('cfgAutoSyncInterval').value = '30';
      await saveSettings();
    })()`);
    // Снимаем конфиг сразу: ручной запуск ниже сохраняет настройки ещё раз (WebDAV-поля).
    const savedAuto = !!(lastSetConfig && lastSetConfig.autoSyncEnabled === true && lastSetConfig.autoSyncIntervalMin === 30);
    await js(`(async function(){
      elModal.classList.add('open');
      renderConfig();
      document.getElementById('btnAutoSyncNow').click();
      await new Promise(function(r){ setTimeout(r, 300); });
      elModal.classList.remove('open');
    })()`);
    const syncStatusText = await js(`(document.getElementById('syncStatus') || {}).textContent || ''`);
    record('auto-sync: settings saved and manual run status',
      savedAuto && /закладки \+2/.test(syncStatusText),
      { savedAuto, syncStatusText });
    // Диспетчер задач: строки по вкладкам, сводка, Shift+Esc открывает/закрывает.
    const tm = await js(`(async function(){
      openTaskManager();
      await new Promise(function(r){ setTimeout(r, 400); });
      var rows = document.querySelectorAll('#tmList .tm-row').length;
      var summary = (document.getElementById('tmSummary') || {}).textContent || '';
      closeTaskManager();
      var openAfter = document.getElementById('taskManagerModal').classList.contains('open');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', shiftKey: true, bubbles: true, cancelable: true }));
      await new Promise(function(r){ setTimeout(r, 150); });
      var openByKey = document.getElementById('taskManagerModal').classList.contains('open');
      closeTaskManager();
      var withWc = tabs.filter(function(t){ return !!wcIdOfTab(t); }).length;
      return { rows: rows, withWc: withWc, tabCount: tabs.length, summary: summary, openAfter: openAfter, openByKey: openByKey };
    })()`);
    // Строка на каждую вкладку с живым процессом; сводка и Shift+Esc работают.
    record('task manager: rows, summary, Shift+Esc', tm && tm.rows === tm.withWc && tm.rows > 0 && /CPU/.test(tm.summary) && !tm.openAfter && tm.openByKey, tm);
    shServer.closeAllConnections && shServer.closeAllConnections();
    await new Promise((r) => shServer.close(r));
    await js(`(function(){ config.useWebContentsView = false; closeTab('${wcvTabId}'); })()`);
    record('WebContentsView tab (flag on)', wcv && wcv.title === 'WCV' && wcvGuestH === wcv.rectH && wcv.wcId, { ...wcv, guestH: wcvGuestH });

    // Фаза 2: несколько WCV-вкладок, split-view и скрытие под оверлеями.
    const wcv2 = await js(`(async function(){
      try {
        config.useWebContentsView = true;
        var a = await newTab('data:text/html,<title>A</title><h1>a</h1>');
        var b = await newTab('data:text/html,<title>B</title><h1>b</h1>');
        await new Promise(function(r){ setTimeout(r, 2000); });
        activeTabId = a;
        openSplitView(b);
        await new Promise(function(r){ setTimeout(r, 400); });
        var ta = tabs.find(function(x){ return x.id === a; });
        var tb = tabs.find(function(x){ return x.id === b; });
        var sa = await mixApi.wcv.action(ta.webview.dataset.wcvId, 'state');
        var sb = await mixApi.wcv.action(tb.webview.dataset.wcvId, 'state');
        elModal.classList.add('open');
        await new Promise(function(r){ setTimeout(r, 300); });
        var sa2 = await mixApi.wcv.action(ta.webview.dataset.wcvId, 'state');
        elModal.classList.remove('open');
        await new Promise(function(r){ setTimeout(r, 300); });
        var sa3 = await mixApi.wcv.action(ta.webview.dataset.wcvId, 'state');
        var out = { a: sa, b: sb, overlayHidden: !sa2.visible, restored: sa3.visible, widths: [sa.bounds.width, sb.bounds.width] };
        closeSplitView();
        closeTab(a);
        closeTab(b);
        config.useWebContentsView = false;
        return out;
      } catch (e) { config.useWebContentsView = false; return { error: e.message }; }
    })()`);
    record('WebContentsView split + overlays', wcv2 && wcv2.a && wcv2.b && wcv2.overlayHidden && wcv2.restored && (wcv2.widths[0] + wcv2.widths[1] >= 1000), wcv2);

    // ---- WebContentsView: capture/PDF/hibernate/context menu ----
    await js(`config.useWebContentsView = true;`);
    const advA = await js(`newTab('data:text/html,<title>ADV-A</title><h1>a</h1>')`);
    const advB = await js(`newTab('data:text/html,<title>ADV-B</title><h1>b</h1>')`);
    await new Promise((r) => setTimeout(r, 2000));
    const adv = await js(`(async function(){
      var a = tabs.find(function(x){ return x.id === '${advA}'; });
      var wcvId = a.webview.dataset.wcvId;
      setActiveTab(a.id);
      await new Promise(function(r){ setTimeout(r, 500); });
      var dataUrl = (await a.webview.capturePage()).toDataURL();
      var pdf = await a.webview.printToPDF({});
      setActiveTab('${advB}');
      await new Promise(function(r){ setTimeout(r, 300); });
      hibernateTab(a, { force: true });
      await new Promise(function(r){ setTimeout(r, 700); });
      var sleep = await mixApi.wcv.action(wcvId, 'state');
      var sleepUrl = sleep ? sleep.url : 'discarded';
      var sleepVisible = sleep ? sleep.visible : false;
      await wakeHibernatedTab(a);
      await new Promise(function(r){ setTimeout(r, 1200); });
      var wake = await mixApi.wcv.action(wcvId, 'state');
      setActiveTab(a.id);
      await new Promise(function(r){ setTimeout(r, 400); });
      var wake2 = await mixApi.wcv.action(wcvId, 'state');
      return { wcvId: wcvId, dataUrl: String(dataUrl).slice(0, 22), pdfLen: pdf ? (pdf.length || pdf.byteLength || 0) : 0, sleepUrl: sleepUrl, sleepVisible: sleepVisible, wakeUrl: wake ? wake.url : null, wakeVisible: !!(wake2 && wake2.visible) };
    })()`);
    // capturePage в офскрин-окне может вернуть пустое изображение (компоузер не рисует);
    // проверяем PDF и hibernation, dataUrl оставляем в деталях.
    record('WebContentsView pdf/hibernate', adv.pdfLen > 100 && (adv.sleepUrl === 'about:blank' || adv.sleepUrl === 'discarded') && !adv.sleepVisible && adv.wakeVisible, adv);

    win.webContents.send('wcv:event', { id: adv.wcvId, event: 'contextmenu', payload: { x: 10, y: 10 } });
    await new Promise((r) => setTimeout(r, 500));
    const ctx = await js(`(async function(){
      var open = document.getElementById('wvMenu').classList.contains('open');
      var st = await mixApi.wcv.action('${adv.wcvId}', 'state');
      closeWvMenu();
      await new Promise(function(r){ setTimeout(r, 400); });
      var st2 = await mixApi.wcv.action('${adv.wcvId}', 'state');
      return { open: open, hidden: !st.visible, restored: st2.visible };
    })()`);
    record('WebContentsView context menu', ctx.open && ctx.hidden && ctx.restored, ctx);

    // PDF-вкладка: печатаем PDF и открываем его как data:application/pdf в WCV.
    const pdfTabId = await js(`(async function(){
      var pdf = await tabs.find(function(x){ return x.id === '${advA}'; }).webview.printToPDF({});
      var bytes = new Uint8Array(pdf);
      var s = '';
      for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      return newTab('data:application/pdf;base64,' + btoa(s));
    })()`);
    await new Promise((r) => setTimeout(r, 2500));
    const pdfState = await js(`(async function(){
      var t = tabs.find(function(x){ return x.id === '${pdfTabId}'; });
      var st = await mixApi.wcv.action(t.webview.dataset.wcvId, 'state');
      var h = await t.webview.executeJavaScript('innerHeight').catch(function(){ return -1; });
      return { url: String(st.url).slice(0, 30), h: h };
    })()`);
    record('WebContentsView PDF tab', pdfState.url.startsWith('data:application/pdf') && pdfState.h > 100, pdfState);

    // Стартовая страница: карточка статистики щита из ?stats= (и скрыта без данных).
    const startWin = new BrowserWindow({
      show: false, x: -20000, y: -20000, width: 1000, height: 700,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    await startWin.loadFile(path.join(ROOT, 'start.html'), { query: { lang: 'ru', stats: JSON.stringify({ a: 5, t: 3, b: 4128768, m: 2430000 }) } });
    await new Promise((r) => setTimeout(r, 400));
    const startStats = await startWin.webContents.executeJavaScript(`(function(){
      var el = document.getElementById('privacyStats');
      return { hidden: el.hidden, blocked: document.getElementById('statBlocked').textContent,
        saved: document.getElementById('statSaved').textContent, time: document.getElementById('statTime').textContent };
    })()`);
    await startWin.loadFile(path.join(ROOT, 'start.html'), { query: { lang: 'ru' } });
    const startNoStats = await startWin.webContents.executeJavaScript(`document.getElementById('privacyStats').hidden`);
    startWin.destroy();
    record('start page shield stats', startStats.hidden === false && startStats.blocked === '8' && startNoStats === true, { ...startStats, noStatsHidden: startNoStats });

    // Перестановка вкладок drag&drop (shell DOM).
    const dragTest = await js(`(async function(){
      try {
        var a = await newTab('data:text/html,<title>DragA</title>');
        var b = await newTab('data:text/html,<title>DragB</title>');
        await new Promise(function(r){ setTimeout(r, 600); });
        var order = function(){ return tabs.map(function(t){ return t.id; }).filter(function(id){ return id === a || id === b; }); };
        var before = order();
        var elA = document.querySelector('.tab[data-tab-id="' + a + '"]');
        var elB = document.querySelector('.tab[data-tab-id="' + b + '"]');
        var dt = new DataTransfer();
        var probe = document.createElement('div');
        document.body.appendChild(probe);
        var probeHit = 0;
        probe.addEventListener('drop', function(){ probeHit++; });
        probe.dispatchEvent(new DragEvent('drop', { bubbles:true, cancelable:true, dataTransfer: dt }));
        probe.remove();
        elA.dispatchEvent(new DragEvent('dragstart', { bubbles:true, dataTransfer: dt }));
        var ds = dragSource;
        var dragging = elA.classList.contains('dragging');
        elB.dispatchEvent(new DragEvent('dragover', { bubbles:true, cancelable:true, dataTransfer: dt }));
        var dragOver = elB.classList.contains('drag-over');
        var elBHit = 0;
        elB.addEventListener('drop', function(){ elBHit++; });
        elB.dispatchEvent(new DragEvent('drop', { bubbles:true, cancelable:true, dataTransfer: dt }));
        var afterDrop = order();
        var dragOverAfter = elB.classList.contains('drag-over');
        elA.dispatchEvent(new DragEvent('dragend', { bubbles:true, dataTransfer: dt }));
        await new Promise(function(r){ setTimeout(r, 200); });
        var after = order();
        closeTab(a);
        closeTab(b);
        return { before: before, after: after, afterDrop: afterDrop, dragOver: dragOver, dragOverAfter: dragOverAfter, dragSource: ds, dragging: dragging, probeHit: probeHit, elBHit: elBHit };
      } catch (e) { return { error: e.message }; }
    })()`);
    record('tab drag reorder', !!(dragTest && dragTest.before && dragTest.after && dragTest.before[0] === dragTest.after[1] && dragTest.before[1] === dragTest.after[0]), dragTest);

    // ---- WebContentsView: скачивание и window.open ----
    const dlServer = http.createServer((req, res) => {
      res.setHeader('Content-Type', 'text/plain');
      res.setHeader('Content-Disposition', 'attachment; filename="e2e.txt"');
      res.end('hello download');
    });
    await new Promise((r) => dlServer.listen(0, '127.0.0.1', r));
    const dlPath = path.join(os.tmpdir(), 'mix-e2e-download.txt');
    try { fs.rmSync(dlPath, { force: true }); } catch { /* ignore */ }
    let downloadSeen = null;
    session.fromPartition('persist:e2e').on('will-download', (event, item) => {
      item.setSavePath(dlPath);
      downloadSeen = dlPath;
    });

    let popupUrl = null;
    app.on('web-contents-created', (event, contents) => {
      try { contents.setWindowOpenHandler(({ url }) => { popupUrl = url; return { action: 'deny' }; }); } catch { /* ignore */ }
    });

    await js(`config.useWebContentsView = true;`);
    const dlTab = await js(`newTab('http://127.0.0.1:${dlServer.address().port}/file.txt')`);
    await new Promise((r) => setTimeout(r, 2500));
    record('WebContentsView download', !!downloadSeen && fs.existsSync(downloadSeen), { path: downloadSeen });

    const popTab = await js(`newTab('data:text/html,<title>POP</title>')`);
    await new Promise((r) => setTimeout(r, 1500));
    await js(`(function(){ var t = tabs.find(function(x){ return x.id === '${popTab}'; }); return t.webview.executeJavaScript("window.open('https://example.org/popup','_blank')", true); })()`);
    await new Promise((r) => setTimeout(r, 800));
    record('WebContentsView window.open', popupUrl === 'https://example.org/popup', { popupUrl });

    // Экономия памяти: при превышении лимита фоновые вкладки усыпляются.
    const mem = await js(`(async function(){
      config.memorySaver = true;
      config.memoryLimitMB = 50;
      var a = await newTab('data:text/html,<title>MA</title>');
      var b = await newTab('data:text/html,<title>MB</title>');
      await new Promise(function(r){ setTimeout(r, 400); });
      var ta = tabs.find(function(x){ return x.id === a; });
      var tb = tabs.find(function(x){ return x.id === b; });
      ta.lastActiveAt = Date.now() - 10 * 60 * 1000;
      tb.lastActiveAt = Date.now() - 10 * 60 * 1000;
      var victims = await enforceMemoryLimit();
      var slept = tabs.filter(function(x){ return x.sleeping; }).map(function(x){ return x.id; });
      closeTab(a); closeTab(b);
      config.memoryLimitMB = 0;
      return { victims: victims, slept: slept };
    })()`);
    record('memory pressure hibernates background tabs', mem.victims.length >= 1 && mem.slept.indexOf(mem.victims[0]) >= 0, mem);
    // Свёрнутое окно: фоновые вкладки усыпляются сразу, активная — нет.
    const memHidden = await js(`(async function(){
      config.memorySaver = true;
      var a = await newTab('data:text/html,<title>HA</title>');
      var b = await newTab('data:text/html,<title>HB</title>');
      await new Promise(function(r){ setTimeout(r, 400); });
      var slept = hibernateHiddenWindowTabs(true);
      var ta = tabs.find(function(x){ return x.id === a; });
      var tb = tabs.find(function(x){ return x.id === b; });
      var out = { slept: slept, aSleep: !!ta.sleeping, bSleep: !!tb.sleeping };
      closeTab(a); closeTab(b);
      return out;
    })()`);
    record('hidden window hibernates background tabs', memHidden.slept.length >= 1 && memHidden.aSleep === true && memHidden.bSleep === false, memHidden);

    await js(`closeTab('${dlTab}'); closeTab('${popTab}'); config.useWebContentsView = false;`);
    dlServer.closeAllConnections && dlServer.closeAllConnections();
    await new Promise((r) => dlServer.close(r));
    await js(`closeTab('${pdfTabId}')`);

    await js(`closeTab('${advA}'); closeTab('${advB}'); config.useWebContentsView = false;`);

  } catch (e) {
    record('e2e run', false, { error: e && e.message });
  }

  const failed = results.filter((r) => !r.pass).length;
  console.log('E2E: ' + (results.length - failed) + '/' + results.length + ' passed');
  await new Promise((r) => setTimeout(r, 200));
  app.exit(failed ? 1 : 0);
});

// Глобальный watchdog: набор вырос (реальные серверы, автозаполнение, сессии)
// и на медленном CI-раннере 60 с мало.
setTimeout(() => { console.log('E2E TIMEOUT'); app.exit(2); }, 240000);
