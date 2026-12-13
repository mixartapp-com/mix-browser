# MIX Browser — полный обратный инжиниринг (1.2.17, исторический срез)

> **Актуальность:** этот документ описывает состояние на версии 1.2.17. Текущий аудит,
> исправления и история версий до 1.2.58+ ведутся в [`FUNCTIONAL-AUDIT.md`](./FUNCTIONAL-AUDIT.md).

Архитектура, IPC, состояние, click-path, баги, безопасность/приватность, `suruuk.ru`/`mix-search`, WebView2, исправленное, пробелы/новые фичи.

См. код и коммиты `fc79e86` / `44bf7de`. `npm test` 30/30, `node --check` ок, `dist:win` собирается.

## Архитектура
Electron 28 (**Chromium**, **НЕ WebView2**), main `main.js`, preload `preload.js` `window.mixAPI`, renderer `index.html`+`mix-icons.js`, `<webview>`, `mix-search` `search-engine/server.js` (`127.0.0.1:3456`, forked), `mix` protocol (оживлён: `protocol.handle('mix')`), shell `getShellUrl` remote `https://suruuk.ru` + локальный `file://` fallback + `mixAPI`, `electron-store`, отдельный `browser-features` store.

**IPC:** ~85 `ipcMain.handle`, ~55 `ipcRenderer.invoke`, 0 `ipcMain.on`, ~3事件. `mixAPI` — единое API рендереру.

## Что работает (корректно)
- Адресная строка / `navigateTo`: `http`→`https` (forceHttps), распознавание поиска, `www.`, fallback на поисковик.
- Навигация: back/forward/reload/hard reload, zoom за вкладку, find-in-page, reader, скриншоты, PDF-сохранение (без `Buffer`, `Uint8Array`→base64).
- Вкладки: открыть/закрыть/переключить, рендер, клавиатура (стрелки/Home/End), заクリтирование сессии (`session-save/get/clear`).
- История: запись реальных посещений из webview (`did-navigate` → `mixAPI.historyAdd`, не инкогнито), `historyGet/historyRemove/historyClear`, `trackVisit` с длительностью, `loadHistoryUrl` → вкладку (не shell).
- Закладки: полный CRUD, папки, поиск, drag-and-drop, импорт/экспорт JSON/CSV.
- Пароли: AES-256-GCM + уникальный ключ на установку (`.pwdkey` 0600), миграция legacy CBC, `passwordGet` только оболочка (`isTrustedShellSender`), показ через копирование в буфер (`copyText`), не вывод пароля на экран.
- Загрузки: `will-download` хендлер, прогресс, тост о завершении, панель загрузок с автообновлением.
- Очистка данных: куки/локальное хранилище всех сессий, история, пароли, сессия, закладки, загрузки, история поиска, вкладки.
- Настройки: Tor, прокси, ad/tracker блокировка, force HTTPS, поисковик, safe search, регион, плотность табов, звук, восстановление сессии, домен, домашняя страница, Zen-режим, DoH.
- **Новое:** приватность — `noCookies`/`dnt`/`anonymizeIP` toggles в UI + реальное применение (заголовки DNT/Sec-GPC, удаление Cookie/Set-Cookie) на всех сессиях.
- Расширения (папка + Chrome Web Store CRX, `extract-zip` v2), сжатие данных, новости, сертификат, крипто (encrypt/decrypt), импорт/экспорт.
- Tor: проверка доступности прокси, применение `setProxy` к сессии, переприменение при смене настроек (`reapplySessionSettings`).
- **Новое:** автообновление через GitHub Releases (`checkForUpdates`/`downloadUpdate`/`installUpdate`), кнопка в настройках, событие `update:available`.
- shell.openExternal allowlist (только `http:`/`https:`).
- mіх:// protocol handler с traversal-защитой.
- webview изоляция: обычные табы — `persist:mix-main`, инкогнито — эфемерная partition без persist.
- `app.on('web-contents-created')`: `setWindowOpenHandler` (deny + ссылка → новая вкладка), `setPermissionRequestHandler` (deny), `setPermissionCheckHandler` (false), `will-attach-webview` (strip preload, sandbox/contextIsolation/webSecurity).
- `setupWebRequestFilter` на `session.defaultSession` + гостевых сессиях (ad/tracker списки).
- `render-process-gone` — перезагрузка только на `crashed/killed`, не `clean-exit`.
- `btnOpenHome` — реальный переход на home.
- Клавиатура: `Ctrl+Shift+H` historia, `Ctrl+Shift+J` загрузки, `Ctrl+W` закрыть таб (без shift), `Ctrl+D` закладка, `Ctrl+Shift+T` восстановить.
- `saveWindowState` `{id,state}`, `printPageToPdf` без `Buffer`, `escapeAttr`, `mixAPI.bookmarksAdd folderId`.

## Что ещё не сделано / честные пробелы
- **CSP `unsafe-inline`** (`script-src 'self' 'unsafe-inline'`) — остаётся, т.к. индекс html заполнен инлайн-обработчиками `<script>`/`onclick`. Полное удаление требует крупного рефактора рендерера (неизбыточно рискованно без визуальной проверки). Ограничиваем ущерб: `connect-src 'self' https://suruuk.ru`, `object-src 'none'`, `base-uri 'self'`.
- **Linux-сборка** — `dist:linux` падает на Windows (нет `mksquashfs`); WSL без node/npm. Собираются только Windows-установщики.
- **suruuk.ru деплой** — не выполнен (не согласован способ: `scp`/`git pull` для `mix` vs `/opt/mix-search` vs `/var/www/suruk`).
- mix-search: `searchTimeMs` добавлен; `norm`/`qExternal` формы API duckduckgo/brave/yandex не полностью проверены (внешний поиск не вызывается из UI); `f-ml-model` пустой; нет админ-аутентификации mix-search.
- **WebView2** — это Electron Chromium, не WebView2; тёмный футер/блокирующие фрагменты устранены через `.status-bar {display:none}` + `.empty {pointer-events:none}`.
- Tor требует запущенного Tor-прокси (127.0.0.1:9050/9150); по умолчанию выключен.
- `mixAPI` на удалённой оболочке suruuk.ru — доверие к оболочке.
- `safeStorage` ОС не используется (свой ключ в userdata).
- `sw.js` (сервис-воркер) не доработан.
- Новые фичи (§планы): не все реализованы.

## Сборка иリリース
- Установщик Windows: `release/MIX Browser Setup 1.2.17.exe` + `.blockmap`, `release/MIX Browser 1.2.17.exe` (portable).
- Версия: **1.2.17** (package.json + extraMetadata).
- Ветка: `mix-yakutia-frontend-release`.
