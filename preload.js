const { contextBridge, ipcRenderer } = require('electron');

// API, доступное в окне браузера (window.mixAPI)
contextBridge.exposeInMainWorld('mixAPI', {
  // === Настройки ===
  getConfig: () => ipcRenderer.invoke('browser:get-config'),
  setConfig: (config) => ipcRenderer.invoke('browser:set-config', config),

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
  appVersion: () => ipcRenderer.invoke('browser:app-version'),

  // === Состояние ===
  saveWindowState: (state) => ipcRenderer.invoke('browser:save-window-state', { id: null, state }),
  onUrlChanged: (cb) => {
    const handler = (_e, url) => cb(url);
    ipcRenderer.on('url-changed', handler);
    return () => ipcRenderer.removeListener('url-changed', handler);
  },

  // === Событие: открыть новую вкладку (из обработчика window.open) ===
  onOpenNewTab: (cb) => {
    const handler = (_e, url) => cb(url);
    ipcRenderer.on('open-new-tab', handler);
    return () => ipcRenderer.removeListener('open-new-tab', handler);
  },

  // === Обновления ===
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: (url) => ipcRenderer.invoke('update:download', url),
  onUpdateAvailable: (cb) => {
    const handler = (_e, info) => cb(info);
    ipcRenderer.on('update:available', handler);
    return () => ipcRenderer.removeListener('update:available', handler);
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
  passwordSet: (origin, username, password) => ipcRenderer.invoke('browser:password-set', { origin, username, password }),
  passwordDelete: (origin, username) => ipcRenderer.invoke('browser:password-delete', { origin, username }),
  passwordGenerate: (length) => ipcRenderer.invoke('browser:password-generate', { length }),
  passwordsClear: () => ipcRenderer.invoke('browser:passwords-clear'),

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

  // === Favicon proxy (main fetch → data: URL, обход CSP img-src) ===
  favicon: (url) => ipcRenderer.invoke('browser:favicon', { url }),

  // === Разрешения per-site ===
  permissionGet: (origin, permission) => ipcRenderer.invoke('browser:permission-get', { origin, permission }),
  permissionSet: (origin, permission, granted) => ipcRenderer.invoke('browser:permission-set', { origin, permission, granted }),
  permissionList: (origin) => ipcRenderer.invoke('browser:permission-list', { origin }),
  permissionClear: (origin) => ipcRenderer.invoke('browser:permission-clear', { origin }),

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
  historyAdd: (url, title, duration) => ipcRenderer.invoke('browser:history-add', { url, title, duration }),

  // === Расширения (Chrome Web Store + распакованные папки) ===
  extensionsList: () => ipcRenderer.invoke('browser:extensions-list'),
  extensionsAdd: (opts) => ipcRenderer.invoke('browser:extensions-add', opts || {}),
  extensionsRemove: (id, path) => ipcRenderer.invoke('browser:extensions-remove', { id, path }),
  extensionsDownloadCws: (extensionId) => ipcRenderer.invoke('browser:extensions-download-cws', { extensionId }),

  // === Печать (PDF-сохранение) ===
  savePdf: (base64, filename) => ipcRenderer.invoke('browser:save-pdf', { data: base64, filename }),

  // === Безопасность соединения (сертификат хоста) ===
  certificateInfo: (url) => ipcRenderer.invoke('browser:certificate-info', { url }),

  // === Сжатие данных пользователя ===
  compressData: () => ipcRenderer.invoke('browser:compress-data'),

  // === Новости (RSS-фид) ===
  newsFeed: () => ipcRenderer.invoke('browser:news-feed'),
});
