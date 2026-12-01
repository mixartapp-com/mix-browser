# MIX Browser — полный обратный инжиниринг (1.2.16)

Архитектура, IPC, состояние, click-path, баги, безопасность/приватность, `suruuk.ru`/`mix-search`, WebView2, исправленное, пробелы/новые фичи.

См. полный отчёт. Кратко применяемые исправления — ниже.

## Архитектура
Electron 28 (**Chromium**, **НЕ WebView2**), main `main.js`, preload `preload.js` `window.mixAPI`, renderer `index.html`+`mix-icons.js`, `<webview>`, `mix-search` `search-engine/server.js` (`127.0.0.1:3456`, forked), `mix` protocol (dead), shell `getShellUrl` remote `https://suruuk.ru` + local `file://` fallback + `mixAPI`, `electron-store`, отдельный `browser-features` store.

## Ключевые баги
- History записывалась на shell, не на webview; `trackVisit` no-op; `history-add` отсутствовал.
- `browser:load-history-url` грузил shell, не вкладку; `file:`.
- `mixAPI.setConfig`→`{ok:true}`; `saveSettings` чистил `config`.
- `restoreSession`/`domain`/`extensions`/`noCookies`/`dnt`/`anonymizeIP`/`tabSound`/`searchEnabled`/`searchSafeSearch`/`searchRegion` не пробрасывались.
- `mixAPI.saveWindowState` несовпадение `{id,state}`.
- `browser:new-window` с url→`open-new-tab`, не `createWindow`; гонки.
- `printPageToPdf` `Buffer.from` в sandbox.
- `extractCrx` `extract-zip` v2 + callback → hang.
- `browser:save-window-state` unused.
- `Ctrl+Shift+H`/`J`, `Ctrl+D`, `Ctrl+Shift+W`, `Ctrl+Shift+T`(Tor vs restore).
- `btnOpenHome`→`setActiveTab(tabs[0])`, не home.
- `render-process-gone` reload на `clean-exit`.
- Webview `partition` unset→`session.defaultSession`; incognito не изолирован; ad/tracker/Tor на shell session.
- `allowpopups`; нет `will-attach-webview`/`web-contents-created`/`setPermissionRequestHandler`.
- CSP `unsafe-inline`; `escapeHtml` не `'`/`"`; innerHTML inline handlers; `mixAPI` на remote shell.
- Passwords hardcoded key, no integrity, `passwordGet` plaintext, `cryptoDecrypt`, `passwordSet`→encrypted, no `safeStorage`.
- mix-search `/api/search/external` broken; `qExternal` `http`+double-encode; `searchTimeMs`; `securityConfig` undefined; `f-ml-model` empty.
- `mix` protocol; `mixAPI.bookmarksAdd` folderId; `downloadsAdd`; `will-download`; `sw.js`.
- `mix-icons` `mix-icon-zoom-2` etc; `render-process`; `saveSettings`; `duplicateTab` etc (часть исправлено).

## Применяемые исправления (этот раунд)
См. код. `npm test`.
