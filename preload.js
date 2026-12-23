const { contextBridge, ipcRenderer } = require('electron');

// API, доступное в окне браузера (window.mixAPI)
contextBridge.exposeInMainWorld('mixAPI', {
  // === Настройки ===
  getConfig: () => ipcRenderer.invoke('browser:get-config'),
  langPacksList: () => ipcRenderer.invoke('browser:lang-packs-list'),
  langPacksOpen: () => ipcRenderer.invoke('browser:lang-packs-open'),
  setConfig: (config) => ipcRenderer.invoke('browser:set-config', config),
  configReset: () => ipcRenderer.invoke('browser:config-reset'),
  configExport: () => ipcRenderer.invoke('browser:config-export'),

  // === Профили ===
  profilesList: () => ipcRenderer.invoke('browser:profiles-list'),
  profileCreate: (name) => ipcRenderer.invoke('browser:profile-create', { name }),
  profileRename: (id, name) => ipcRenderer.invoke('browser:profile-rename', { id, name }),
  profileDelete: (id) => ipcRenderer.invoke('browser:profile-delete', { id }),
  profileSwitch: (id) => ipcRenderer.invoke('browser:profile-switch', { id }),

  // === Синхронизация профиля (общая папка) ===
  syncChooseDir: () => ipcRenderer.invoke('browser:sync-choose-dir'),
  syncExport: (passphrase) => ipcRenderer.invoke('browser:sync-export', { passphrase }),
  syncImport: (passphrase) => ipcRenderer.invoke('browser:sync-import', { passphrase }),
  webdavUpload: (passphrase) => ipcRenderer.invoke('browser:webdav-upload', { passphrase }),
  webdavDownload: (passphrase) => ipcRenderer.invoke('browser:webdav-download', { passphrase }),

  // === Окна ===
  newWindow: (opts) => ipcRenderer.invoke('browser:new-window', {
    url: opts.url,
    tor: opts.tor,
    incognito: opts.incognito,
  }),
  openExternal: (url) => ipcRenderer.invoke('browser:open-external', url),

  // === Скриншоты ===
  screenshot: (id, rect) => ipcRenderer.invoke('browser:screenshot', { id, rect }),

  // === Tor ===
  torStatus: () => ipcRenderer.invoke('browser:tor-status'),
  platform: () => ipcRenderer.invoke('browser:platform'),
  titlebarOverlay: (opts) => ipcRenderer.invoke('browser:titlebar-overlay', opts || {}),
  appVersion: () => ipcRenderer.invoke('browser:app-version'),

  // === WebContentsView-вкладки (экспериментальная фаза 1) ===
  wcv: {
    create: (opts) => ipcRenderer.invoke('wcv:create', opts || {}),
    setBounds: (id, bounds) => ipcRenderer.invoke('wcv:set-bounds', { id, bounds }),
    hide: (id) => ipcRenderer.invoke('wcv:hide', { id }),
    close: (id) => ipcRenderer.invoke('wcv:close', { id }),
    navigate: (id, url) => ipcRenderer.invoke('wcv:navigate', { id, url }),
    action: (id, action, arg) => ipcRenderer.invoke('wcv:action', { id, action, arg }),
    execute: (id, code, userGesture) => ipcRenderer.invoke('wcv:execute', { id, code, userGesture }),
    capture: (id, rect, maxWidth) => ipcRenderer.invoke('wcv:capture', { id, rect, maxWidth }),
    onEvent: (cb) => {
      const handler = (_e, payload) => cb(payload);
      ipcRenderer.on('wcv:event', handler);
      return () => ipcRenderer.removeListener('wcv:event', handler);
    },
  },

  // === Диагностика ===
  logError: (payload) => ipcRenderer.invoke('browser:log-error', payload),
  crashReportsList: () => ipcRenderer.invoke('browser:crash-reports-list'),
  crashReportsClear: () => ipcRenderer.invoke('browser:crash-reports-clear'),
  crashReportsOpen: () => ipcRenderer.invoke('browser:crash-reports-open'),

  // === Состояние ===
  saveWindowState: (state) => ipcRenderer.invoke('browser:save-window-state', { id: null, state }),
  onUrlChanged: (cb) => {
    const handler = (_e, url) => cb(url);
    ipcRenderer.on('url-changed', handler);
    return () => ipcRenderer.removeListener('url-changed', handler);
  },

  // === Событие: открыть .onion в Tor-вкладке (из навигации гостевой страницы) ===
  onOpenTorTab: (cb) => {
    const handler = (_e, url) => cb(url);
    ipcRenderer.on('open-tor-tab', handler);
    return () => ipcRenderer.removeListener('open-tor-tab', handler);
  },

  // === Событие: открыть новую вкладку (из обработчика window.open) ===
  onOpenNewTab: (cb) => {
    const handler = (_e, url) => cb(url);
    ipcRenderer.on('open-new-tab', handler);
    return () => ipcRenderer.removeListener('open-new-tab', handler);
  },

  // === Межоконный перенос вкладок ===
  tabDragConsumed: (dragId) => ipcRenderer.invoke('browser:tab-drag-consumed', { dragId }),
  onTabDragConsumed: (cb) => {
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on('tab-drag-consumed', handler);
    return () => ipcRenderer.removeListener('tab-drag-consumed', handler);
  },

  // === Событие: браузерная горячая клавиша нажата внутри гостевой страницы ===
  onShellShortcut: (cb) => {
    const handler = (_e, input) => cb(input);
    ipcRenderer.on('shell-shortcut', handler);
    return () => ipcRenderer.removeListener('shell-shortcut', handler);
  },

  // === Обновления ===
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: (info) => ipcRenderer.invoke('update:download', info),
  installUpdate: (filePath) => ipcRenderer.invoke('update:install', filePath),
  onUpdateAvailable: (cb) => {
    const handler = (_e, info) => cb(info);
    ipcRenderer.on('update:available', handler);
    return () => ipcRenderer.removeListener('update:available', handler);
  },
  onUpdateProgress: (cb) => {
    const handler = (_e, progress) => cb(progress);
    ipcRenderer.on('update:progress', handler);
    return () => ipcRenderer.removeListener('update:progress', handler);
  },

  // === Событие: прогресс/завершение загрузки ===
  onDownloadsUpdated: (cb) => {
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on('downloads:updated', handler);
    return () => ipcRenderer.removeListener('downloads:updated', handler);
  },

  // === Пароли (Password Manager) ===
  passwordsList: () => ipcRenderer.invoke('browser:passwords-list'),
  passwordGet: (origin, username) => ipcRenderer.invoke('browser:password-get', { origin, username }),
  autofillMatch: (origin) => ipcRenderer.invoke('browser:autofill-match', { origin }),
  passwordSet: (origin, username, password) => ipcRenderer.invoke('browser:password-set', { origin, username, password }),
  passwordDelete: (origin, username) => ipcRenderer.invoke('browser:password-delete', { origin, username }),
  passwordGenerate: (length) => ipcRenderer.invoke('browser:password-generate', { length }),
  passwordsClear: () => ipcRenderer.invoke('browser:passwords-clear'),
  passwordBreachCheck: () => ipcRenderer.invoke('browser:password-breach-check'),

  // === Кошелёк: защищённые заметки ===
  notesList: () => ipcRenderer.invoke('browser:notes-list'),
  noteGet: (id) => ipcRenderer.invoke('browser:note-get', { id }),
  noteSet: (id, title, content) => ipcRenderer.invoke('browser:note-set', { id, title, content }),
  noteDelete: (id) => ipcRenderer.invoke('browser:note-delete', { id }),
  otpList: () => ipcRenderer.invoke('browser:otp-list'),
  otpSet: (id, issuer, account, secret) => ipcRenderer.invoke('browser:otp-set', { id, issuer, account, secret }),
  otpDelete: (id) => ipcRenderer.invoke('browser:otp-delete', { id }),

  // === Master password (lock/unlock password manager) ===
  passwordMasterSet: (password) => ipcRenderer.invoke('browser:password-master-set', { password }),
  passwordMasterClear: () => ipcRenderer.invoke('browser:password-master-clear'),
  passwordUnlock: (password) => ipcRenderer.invoke('browser:password-unlock', { password }),
  passwordLock: () => ipcRenderer.invoke('browser:password-lock'),
  passwordLockStatus: () => ipcRenderer.invoke('browser:password-lock-status'),

  // === Очистка данных (Clear browsing data) ===
  clearData: (opts) => ipcRenderer.invoke('browser:clear-data', opts),

  // === История (History) ===
  historyGet: (filters) => ipcRenderer.invoke('browser:history-get', filters),
  historyStats: () => ipcRenderer.invoke('browser:history-stats'),
  historyClear: () => ipcRenderer.invoke('browser:history-clear'),
  loadHistoryUrl: (url) => ipcRenderer.invoke('browser:load-history-url', { url }),

  // === Закладки (Bookmarks) ===
  bookmarksList: () => ipcRenderer.invoke('browser:bookmarks-list'),
  bookmarksSearch: (query) => ipcRenderer.invoke('browser:bookmarks-search', { query }),
  bookmarksAdd: (url, title, folderId) => ipcRenderer.invoke('browser:bookmarks-add', { url, title, folderId }),
  bookmarksCreateFolder: (name, parentId) => ipcRenderer.invoke('browser:bookmarks-create-folder', { name, parentId }),
  bookmarksRemove: (id) => ipcRenderer.invoke('browser:bookmarks-remove', { id }),
  bookmarksMove: (id, folderId) => ipcRenderer.invoke('browser:bookmarks-move', { id, folderId }),
  bookmarksToggle: (id) => ipcRenderer.invoke('browser:bookmarks-toggle', { id }),

  // === Загрузки (Downloads) ===
  downloadsList: () => ipcRenderer.invoke('browser:downloads-list'),
  downloadsAdd: (url, filename, size) => ipcRenderer.invoke('browser:downloads-add', { url, filename, size }),
  downloadsUpdate: (id, percent, status) => ipcRenderer.invoke('browser:downloads-update', { id, percent, status }),
  downloadsRemove: (id) => ipcRenderer.invoke('browser:downloads-remove', { id }),
  downloadsOpen: (id) => ipcRenderer.invoke('browser:downloads-open', { id }),
  downloadsShowInFolder: (id) => ipcRenderer.invoke('browser:downloads-show-in-folder', { id }),
  downloadsPause: (id) => ipcRenderer.invoke('browser:downloads-pause', { id }),
  downloadsResume: (id) => ipcRenderer.invoke('browser:downloads-resume', { id }),
  downloadsCancel: (id) => ipcRenderer.invoke('browser:downloads-cancel', { id }),
  downloadsClear: () => ipcRenderer.invoke('browser:downloads-clear'),
  chooseDownloadDir: () => ipcRenderer.invoke('browser:choose-download-dir'),
  openDownloadDir: (dir) => ipcRenderer.invoke('browser:open-download-dir', { dir }),

  // === Событие: закладки изменились (для панели закладок) ===
  onBookmarksChanged: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('bookmarks:changed', handler);
    return () => ipcRenderer.removeListener('bookmarks:changed', handler);
  },

  // === Favicon proxy (main fetch → data: URL, обход CSP img-src) ===
  favicon: (url) => ipcRenderer.invoke('browser:favicon', { url }),

  // === Аналитика (дашборд в настройках) ===
  analytics: () => ipcRenderer.invoke('browser:analytics'),

  // === Статистика щита (отчёт о приватности) ===
  privacyTotals: () => ipcRenderer.invoke('browser:privacy-totals'),
  privacyReset: () => ipcRenderer.invoke('browser:privacy-reset'),

  // === Плейлист ===
  playlistList: () => ipcRenderer.invoke('browser:playlist-list'),
  playlistAdd: (item) => ipcRenderer.invoke('browser:playlist-add', item),
  playlistRemove: (id) => ipcRenderer.invoke('browser:playlist-remove', { id }),
  playlistClear: () => ipcRenderer.invoke('browser:playlist-clear'),

  // === Импорт из других браузеров ===
  importBrowsersScan: () => ipcRenderer.invoke('browser:import-browsers-scan'),
  importBrowsersApply: (source) => ipcRenderer.invoke('browser:import-browsers-apply', source),

  // === Адреса для автозаполнения ===
  addressList: () => ipcRenderer.invoke('browser:address-list'),
  addressSet: (address) => ipcRenderer.invoke('browser:address-set', address),
  addressDelete: (id) => ipcRenderer.invoke('browser:address-delete', { id }),

  // === Фоновая синхронизация (WebDAV) ===
  autoSyncNow: () => ipcRenderer.invoke('browser:auto-sync-now'),
  autoSyncStatus: () => ipcRenderer.invoke('browser:auto-sync-status'),
  onSyncStatus: (cb) => {
    const handler = (_e, st) => cb(st);
    ipcRenderer.on('sync:status', handler);
    return () => ipcRenderer.removeListener('sync:status', handler);
  },

  // === Диспетчер задач вкладок ===
  processMetrics: (ids) => ipcRenderer.invoke('browser:process-metrics', { ids: ids || [] }),

  // === Щит (Brave Shields-стиль): посайтовые настройки и счётчики ===
  shieldsGet: (origin, wcId) => ipcRenderer.invoke('shields:get', { origin, wcId }),
  shieldsSet: (origin, key, value) => ipcRenderer.invoke('shields:set', { origin, key, value }),
  shieldsResetSite: (origin) => ipcRenderer.invoke('shields:reset-site', { origin }),
  shieldsUpdateLists: () => ipcRenderer.invoke('shields:update-lists'),

  // === Разрешения per-site ===
  permissionGet: (origin, permission) => ipcRenderer.invoke('browser:permission-get', { origin, permission }),
  permissionSet: (origin, permission, granted) => ipcRenderer.invoke('browser:permission-set', { origin, permission, granted }),
  permissionList: (origin) => ipcRenderer.invoke('browser:permission-list', { origin }),
  permissionClear: (origin) => ipcRenderer.invoke('browser:permission-clear', { origin }),
  clearSiteData: (origin, silent) => ipcRenderer.invoke('browser:clear-site-data', { origin, silent: !!silent }),

  // === Подсказки поиска (MIX Search, через main) ===
  suggest: (query) => ipcRenderer.invoke('browser:suggest', { query }),

  // === Перевод страниц (LibreTranslate, через main) ===
  translate: (texts, target) => ipcRenderer.invoke('browser:translate', { texts, target }),

  // === История поиска (Search History) ===
  searchHistoryGet: (query) => ipcRenderer.invoke('browser:search-history-get', { query }),
  searchHistoryAdd: (query, resultCount, source) => ipcRenderer.invoke('browser:search-history-add', { query, resultCount, source }),
  searchHistoryClear: () => ipcRenderer.invoke('browser:search-history-clear'),

  // === Сессия (Session Restore) ===
  sessionSave: (tabs) => ipcRenderer.invoke('browser:session-save', { tabs }),
  sessionGet: () => ipcRenderer.invoke('browser:session-get'),
  sessionClear: () => ipcRenderer.invoke('browser:session-clear'),

  // === Криптография ===
  cryptoEncrypt: (value) => ipcRenderer.invoke('browser:crypto-encrypt', { value }),
  cryptoDecrypt: (encrypted) => ipcRenderer.invoke('browser:crypto-decrypt', { encrypted }),
  copyText: (text) => ipcRenderer.invoke('browser:clipboard-write', text),

  // === Импорт/экспорт данных (закладки, история, пароли) ===
  exportData: (kind, format, opts) => ipcRenderer.invoke('browser:export-data', { kind, format, savePath: opts && opts.savePath }),
  importData: (kind, opts) => ipcRenderer.invoke('browser:import-data', { kind, ...(opts || {}) }),
  historyRemove: (url) => ipcRenderer.invoke('browser:history-remove-entry', { url }),
  historyRemoveRange: (from, to) => ipcRenderer.invoke('browser:history-remove-range', { from, to }),
  readingList: () => ipcRenderer.invoke('browser:reading-list'),
  readingToggle: (url, title) => ipcRenderer.invoke('browser:reading-toggle', { url, title }),
  readingRemove: (id) => ipcRenderer.invoke('browser:reading-remove', { id }),
  readingClear: () => ipcRenderer.invoke('browser:reading-clear'),
  historyAdd: (url, title, duration) => ipcRenderer.invoke('browser:history-add', { url, title, duration }),

  // === Расширения (Chrome Web Store + распакованные папки) ===
  extensionsList: () => ipcRenderer.invoke('browser:extensions-list'),
  extensionsAdd: (opts) => ipcRenderer.invoke('browser:extensions-add', opts || {}),
  extensionsRemove: (id, path) => ipcRenderer.invoke('browser:extensions-remove', { id, path }),
  extensionsToggle: (id, enabled) => ipcRenderer.invoke('browser:extensions-toggle', { id, enabled }),
  extensionsDownloadCws: (extensionId) => ipcRenderer.invoke('browser:extensions-download-cws', { extensionId }),
  extensionsUpdateAll: () => ipcRenderer.invoke('browser:extensions-update-all'),

  // === Печать (PDF-сохранение) ===
  savePdf: (base64, filename) => ipcRenderer.invoke('browser:save-pdf', { data: base64, filename }),

  // === Скриншоты из редактора (PNG dataUrl → файл + клипборд) ===
  saveScreenshot: (dataUrl, copyOnly) => ipcRenderer.invoke('browser:save-screenshot', { dataUrl, copyOnly: !!copyOnly }),

  // === Безопасность соединения (сертификат хоста) ===
  certificateInfo: (url) => ipcRenderer.invoke('browser:certificate-info', { url }),

  // === Сжатие данных пользователя ===
  compressData: () => ipcRenderer.invoke('browser:compress-data'),

  // === Новости (RSS-фид) ===
  newsFeed: () => ipcRenderer.invoke('browser:news-feed'),
});
