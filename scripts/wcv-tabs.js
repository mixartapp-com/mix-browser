// Менеджер вкладок на WebContentsView (экспериментальная фаза 1).
// Регистрируется и в main.js, и в E2E-харнессе через одинаковый контракт.
function registerWcvIpc(deps) {
  const {
    ipcMain, BrowserWindow, session, WebContentsView,
    isTrustedShellSender, configureSession, getPartition, guestPreload,
  } = deps;

  const tabs = new Map();
  let seq = 0;

  function send(entry, event, payload) {
    try {
      const target = (entry && entry.win && entry.win.webContents && !entry.win.webContents.isDestroyed())
        ? entry.win.webContents
        : (entry && entry.shell);
      if (!target || target.isDestroyed()) return;
      target.send('wcv:event', {
        id: entry.id,
        event,
        // Только клонируемые данные: функции IPC не сериализует.
        payload: { ...(payload || {}) },
      });
    } catch { /* ignore */ }
  }

  function entryFor(e, id) {
    if (!isTrustedShellSender(e)) return null;
    return tabs.get(id) || null;
  }

  // Создаёт (или пересоздаёт после discard) WebContentsView вкладки и подписки
  // на события гостя. entry живёт, пока жива вкладка; view можно уничтожить.
  function attachView(entry, partition, incognito) {
    const part = partition || (incognito ? 'mix-incognito-' + Date.now() : getPartition());
    const ses = session.fromPartition(part, { cache: !incognito });
    try { configureSession(ses); } catch { /* ignore */ }
    // guestPreload: путь или функция «путь|undefined» (зависит от настройки
    // в момент создания вкладки). Document-start shim нужен не только
    // <webview>: без window.chrome/userAgentData вход через Google режется.
    const preloadPath = typeof guestPreload === 'function' ? guestPreload() : guestPreload;
    const view = new WebContentsView({
      webPreferences: {
        session: ses,
        ...(preloadPath ? { preload: preloadPath } : {}),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        spellcheck: false,
      },
    });
    entry.view = view;
    entry.discarded = false;
    entry.win.contentView.addChildView(view);
    view.setBounds(entry.bounds || { x: 0, y: 0, width: 1, height: 1 });
    try { view.setVisible(false); } catch { /* ignore */ }

    const wc = view.webContents;
    const fwd = (name, map) => wc.on(name, (...args) => send(entry, name, map ? map(...args) : {}));
    fwd('did-navigate', (ev, url) => ({ url }));
    fwd('page-title-updated', (ev, title) => ({ title }));
    fwd('page-favicon-updated', (ev, favicons) => ({ favicons }));
    fwd('did-change-theme-color', (ev, themeColor) => ({ themeColor }));
    fwd('media-started-playing');
    fwd('media-paused');
    fwd('will-navigate');
    fwd('did-finish-load');
    fwd('did-fail-load', (ev, errorCode, errorDescription, validatedURL, isMainFrame) => ({ errorCode, errorDescription, validatedURL, isMainFrame }));
    fwd('dom-ready');
    fwd('found-in-page', (ev, result) => ({ result }));
    fwd('context-menu', (ev, params) => ({ x: params.x, y: params.y, linkURL: params.linkURL, selectionText: params.selectionText, isEditable: params.isEditable }));
    wc.on('app-command', (ev, cmd) => {
      if (cmd === 'browser-backward') send(entry, 'mousedown', { button: 3 });
      else if (cmd === 'browser-forward') send(entry, 'mousedown', { button: 4 });
    });
    return wc;
  }

  ipcMain.handle('wcv:create', (e, { partition, incognito } = {}) => {
    if (!isTrustedShellSender(e)) return { error: 'forbidden' };
    try {
      const win = BrowserWindow.fromWebContents(e.sender);
      if (!win) return { error: 'no-window' };
      const id = 'wcv-' + (++seq);
      const entry = { id, win, shell: e.sender, partition, incognito: !!incognito, bounds: null };
      tabs.set(id, entry);
      const wc = attachView(entry, partition, !!incognito);
      return { id, webContentsId: wc.id };
    } catch (err) {
      return { error: err && err.message ? err.message : 'create-failed' };
    }
  });

  ipcMain.handle('wcv:set-bounds', (e, { id, bounds } = {}) => {
    const t = entryFor(e, id);
    if (!t) return false;
    if (bounds) t.bounds = bounds;
    if (!t.view) return true;
    try {
      const b = bounds || {};
      const width = Math.max(0, Math.round(Number(b.width) || 0));
      const height = Math.max(0, Math.round(Number(b.height) || 0));
      const bx = Math.max(0, Math.round(Number(b.x) || 0));
      const by = Math.max(0, Math.round(Number(b.y) || 0));
      t.view.setBounds({ x: bx, y: by, width, height });
      t.bounds = { x: bx, y: by, width, height };
      t.view.setVisible(width > 1 && height > 1);
      t.visible = width > 1 && height > 1;
      return true;
    } catch { return false; }
  });

  ipcMain.handle('wcv:hide', (e, { id } = {}) => {
    const t = entryFor(e, id);
    if (!t) return false;
    if (!t.view) return true;
    try { t.view.setVisible(false); t.visible = false; return true; } catch { return false; }
  });

  ipcMain.handle('wcv:close', (e, { id } = {}) => {
    const t = entryFor(e, id);
    if (!t) return false;
    if (!t.view) { tabs.delete(id); return true; }
    try { t.win.contentView.removeChildView(t.view); } catch { /* ignore */ }
    try { t.view.webContents.close(); } catch { /* ignore */ }
    tabs.delete(id);
    return true;
  });

  ipcMain.handle('wcv:navigate', (e, { id, url } = {}) => {
    const t = entryFor(e, id);
    if (!t || !t.view) return false;
    try { t.view.webContents.loadURL(String(url)).catch(() => {}); return true; } catch { return false; }
  });

  ipcMain.handle('wcv:action', async (e, { id, action, arg } = {}) => {
    const t = entryFor(e, id);
    if (!t) return null;
    // Полный discard: процесс вкладки уничтожается, entry остаётся.
    if (action === 'discard') {
      if (!t.view) return true;
      try { t.win.contentView.removeChildView(t.view); } catch { /* ignore */ }
      try { t.view.webContents.close(); } catch { /* ignore */ }
      t.view = null;
      t.discarded = true;
      t.visible = false;
      return true;
    }
    if (action === 'wake') {
      if (!t.discarded) return true;
      try { attachView(t, t.partition, t.incognito); } catch { return false; }
      return true;
    }
    if (!t.view) return null;
    const wc = t.view.webContents;
    try {
      switch (action) {
        case 'back': wc.goBack(); break;
        case 'forward': wc.goForward(); break;
        case 'reload': wc.reload(); break;
        case 'reloadIgnoringCache': wc.reloadIgnoringCache(); break;
        case 'stop': wc.stop(); break;
        case 'setZoom': wc.setZoomFactor(Number(arg) || 1); break;
        case 'findInPage': wc.findInPage(String((arg && arg.text) || ''), (arg && arg.opts) || {}); break;
        case 'stopFindInPage': wc.stopFindInPage(String(arg || 'clearSelection')); break;
        case 'openDevTools': wc.openDevTools({ mode: 'detach' }); break;
        case 'closeDevTools': wc.closeDevTools(); break;
        case 'setAudioMuted': wc.setAudioMuted(!!arg); break;
        case 'insertCSS': return await wc.insertCSS(String(arg || ''));
        case 'print': await wc.print(); break;
        case 'printToPDF': return await wc.printToPDF(arg || {});
        case 'state': return { visible: !!t.visible, bounds: t.view.getBounds(), url: wc.getURL() };
        default: return null;
      }
      return true;
    } catch (err) {
      return { error: err && err.message ? err.message : 'action-failed' };
    }
  });

  ipcMain.handle('wcv:execute', async (e, { id, code, userGesture } = {}) => {
    const t = entryFor(e, id);
    if (!t || !t.view) return null;
    try { return await t.view.webContents.executeJavaScript(String(code || ''), !!userGesture); } catch { return null; }
  });

  ipcMain.handle('wcv:capture', async (e, { id, rect, maxWidth } = {}) => {
    const t = entryFor(e, id);
    if (!t || !t.view) return { error: 'no-tab' };
    const wc = t.view.webContents;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const usable = (img) => !!img && !img.isEmpty() && img.getSize().width > 1 && img.getSize().height > 1;
    const tryCapture = async () => {
      let img = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        try { img = rect ? await wc.capturePage(rect) : await wc.capturePage(); } catch { img = null; }
        if (usable(img)) return img;
        if (attempt < 3) await sleep(120);
      }
      return null;
    };
    try {
      let img = await tryCapture();
      if (!img && !t.visible) {
        // Неактивная вкладка: view скрыт, кадр пуст. Временно показываем view
        // на прежнем размере за пределами экрана, снимаем и возвращаем всё назад.
        const b = (t.bounds && t.bounds.width > 1 && t.bounds.height > 1) ? t.bounds : t.view.getBounds();
        if (b && b.width > 1 && b.height > 1) {
          const prev = t.view.getBounds();
          try {
            t.view.setBounds({ x: -10000, y: -10000, width: b.width, height: b.height });
            t.view.setVisible(true);
            await sleep(150);
            img = await tryCapture();
          } catch { /* ignore */ }
          try { t.view.setBounds(prev); t.view.setVisible(!!t.visible); } catch { /* ignore */ }
        }
      }
      if (!img) return { error: 'empty-capture' };
      const mw = Math.round(Number(maxWidth) || 0);
      if (mw > 0 && img.getSize().width > mw) {
        try { img = img.resize({ width: mw }); } catch { /* ignore */ }
      }
      return { dataUrl: img.toDataURL(), size: img.getSize() };
    } catch (err) {
      return { error: err && err.message ? err.message : 'capture-failed' };
    }
  });

  return { tabs };
}

module.exports = { registerWcvIpc };
