# Brave-паритет MIX Browser: план реализации

> **Для агентов:** обязательный саб-скилл: superpowers:subagent-driven-development
> (рекомендуется) или superpowers:executing-plans. Шаги с чекбоксами (`- [ ]`).

**Цель:** довести MIX Browser до уровня Brave по UI/UX и функциям, которые
реально стоят на Electron, не ломая существующую приватность.

**Архитектура:** оболочка Electron (main + renderer + sandboxed guest preload),
гостевые страницы на WebContentsView, логика выносится в чистые модули
`scripts/*.js` с тестами `tests/*.test.js` (node:test), UI проверяется
E2E-набором `scripts/e2e/smoke.e2e.js`.

**Стек:** Electron 45, Node 24, CommonJS, node:test, WebContentsView.

**Спека:** `docs/superpowers/specs/2026-12-20-brave-parity-design.md`

## Глобальные ограничения

- Версия приложения не меняется до финальной партии (сейчас 1.2.138).
- CSP: `script-src 'self'`, `style-src 'self'`; inline-обработчики запрещены.
- Новые IPC: только с проверкой доверенного отправителя (`isTrustedShellSender`).
- Секреты: safeStorage/vault, не в рендерер открытым текстом.
- После каждой партии: `npm run test:unit` зелёный (кроме известного давнего
  сбоя `scripts/test-search.js`, если он снова проявится), `npm run e2e` зелёный.
- Строки UI переводятся в i18n и во встроенные языковые паки.
- Запись в `docs/FUNCTIONAL-AUDIT.md` в стиле «Партия N».

## Фокус ревью

- Приватность: новая функция не должна отправлять данные наружу или ослаблять щит.
- Утечка данных сайта: «Забыть сайт», статистика и плейлист не должны писать
  чужие URL/контент в общий профиль.
- Производительность: счётчики щита на каждый запрос не должны делать синхронный I/O.
- Пустые состояния: нулевая статистика, пустой плейлист, отсутствие импортируемых данных.
- Безопасность импорта: файлы других браузеров недоверенные (размер, типы, пути).

---

### Задача 1: Статистика приватности и Brave-стиль новой вкладки

**Файлы:**
- Создать: `scripts/privacy-stats.js`, `tests/privacy-stats.test.js`
- Изменить: `main.js` (bumpCount → агрегат, IPC `browser:privacy-totals`), `preload.js`, `start.html`, `start.css`, `start.js`, `i18n.js`

**Интерфейсы:**
- `mergeTotals(prev, delta) -> Totals` (`{ads, trackers, cookies, scripts, bytesSaved, msSaved, byHost, since}`)
- `formatBytes(n) -> string`, `formatSavedTime(ms) -> string`
- IPC `browser:privacy-totals` → `Totals` (только оболочке)

- [ ] Шаг 1: тест `mergeTotals` (суммирование, кап byHost, устойчивость к мусору), `formatBytes`, `formatSavedTime`
- [ ] Шаг 2: прогон теста, ожидается FAIL (модуля нет)
- [ ] Шаг 3: реализовать `scripts/privacy-stats.js`
- [ ] Шаг 4: `npm test -- tests/privacy-stats.test.js` → PASS
- [ ] Шаг 5: в `main.js` при инкременте счётчиков щита обновлять персистентный агрегат (`userData/privacy-stats.json`, запись с задержкой), зарегистрировать IPC
- [ ] Шаг 6: карточка на `start.html`: «Заблокировано трекеров/рекламы», «Сэкономлено МБ», «Сэкономлено минут»; данные через `?stats=` от оболочки с фолбэком на скрытие блока
- [ ] Шаг 7: `npm run test:unit` и `npm run e2e` → зелёные
- [ ] Шаг 8: запись в `docs/FUNCTIONAL-AUDIT.md`, коммит

### Задача 2: Боковая панель (Brave Sidebar)

**Файлы:**
- Изменить: `index.html` (контейнер рейла), `styles.css`, `app.js` (открытие панелей из рейла), `i18n.js`

**Интерфейсы:**
- `renderSidebar()` рисует иконки: закладки, история, загрузки, кошелёк, список чтения, новости, плейлист; активная панель подсвечивается.
- Настройка `showSidebar` (конфиг), сворачивание.

- [ ] Шаг 1: E2E-проверка присутствия рейла и переключения панели из него
- [ ] Шаг 2: прогон, FAIL
- [ ] Шаг 3: разметка рейла + CSS + делегированные обработчики (`data-call`)
- [ ] Шаг 4: синхронизация с существующими панелями (`openPanel`/`closePanel`)
- [ ] Шаг 5: `npm run e2e` → PASS, `npm run test:unit` → зелёный
- [ ] Шаг 6: аудит + коммит

### Задача 3: Менеджер поисковых движков

**Файлы:**
- Создать: `scripts/search-engines.js`, `tests/search-engines.test.js`
- Изменить: `main.js` (config `searchEngines`, `defaultSearchEngine`), `index.html` (секция настроек), `app.js`, `start.js`

**Интерфейсы:**
- `buildSearchUrl(engine, query) -> string`, `normalizeEngines(list) -> Engine[]` (`{id, name, template, suggestUrl?}`)
- Встроенные: MIX Search, Brave, DuckDuckGo, Яндекс, Google, Bing.

- [ ] Шаг 1: тесты (подстановка `{query}`, кодирование, отбрасывание невалидных шаблонов не http(s), встроенный набор)
- [ ] Шаг 2: FAIL
- [ ] Шаг 3: реализовать модуль
- [ ] Шаг 4: PASS
- [ ] Шаг 5: UI «Поиск» в настройках: выбор по умолчанию, добавление/удаление своего движка (шаблон с `{query}`)
- [ ] Шаг 6: адресная строка и стартовая страница используют выбранный движок
- [ ] Шаг 7: тесты + E2E → зелёные, аудит, коммит

### Задача 4: Отчёт о приватности

**Файлы:**
- Изменить: `main.js` (IPC `browser:privacy-report`), `index.html` (секция «Приватность» в настройках), `app.js`, `scripts/privacy-stats.js`

**Интерфейсы:**
- `report = {totals, topSites: [{host, count}], perDay: [{date, ads, trackers}]}`

- [ ] Шаг 1: тест агрегации по дням/сайтам
- [ ] Шаг 2: FAIL → реализация → PASS
- [ ] Шаг 3: UI-дашборд (карточки + топ доменов + сброс статистики)
- [ ] Шаг 4: E2E на рендер дашборда с фейковыми данными
- [ ] Шаг 5: тесты зелёные, аудит, коммит

### Задача 5: Плейлист

**Файлы:**
- Создать: `scripts/playlist-store.js`, `tests/playlist-store.test.js`
- Изменить: `main.js` (`userData/playlist.json`, IPC list/add/remove/clear), `preload.js`, `index.html` (панель), `app.js`, `styles.css`, контекстное меню страницы

**Интерфейсы:**
- `normalizeItem({url,title,kind}) -> Item|null` (только http(s), media-типы video/audio)
- IPC: `playlist-list`, `playlist-add`, `playlist-remove`, `playlist-clear`

- [ ] Шаг 1: тесты нормализации/дедупа/капов
- [ ] Шаг 2: FAIL → реализация → PASS
- [ ] Шаг 3: «Добавить в плейлист» в контекстном меню медиа/страницы
- [ ] Шаг 4: панель с очередью и плеером (`<video>`/`<audio>` по URL)
- [ ] Шаг 5: E2E: добавление и отображение элемента
- [ ] Шаг 6: тесты зелёные, аудит, коммит

### Задача 6: Онбординг и импорт из других браузеров

**Файлы:**
- Создать: `scripts/import-browsers.js`, `tests/import-browsers.test.js`
- Изменить: `main.js` (IPC `browser:import-browsers`/`browser:import-apply`), `index.html` (welcome-экран), `app.js`, `i18n.js`

**Интерфейсы:**
- `detectBrowserSources(homeDir) -> [{id:'chrome'|'edge'|'firefox', name, bookmarksPath, historyPath, exists}]`
- `parseChromiumBookmarks(json) -> Bookmark[]`, `parseFirefoxPlaces(sqlitePath)` (через `node:sqlite`, read-only копия файла).

- [ ] Шаг 1: тесты на фикстурах (Chrome bookmarks JSON, Firefox bookmarks sqlite-копия, мусорные данные)
- [ ] Шаг 2: FAIL → реализация → PASS
- [ ] Шаг 3: welcome-экран при первом запуске (флаг в конфиге): «Начать», «Импортировать данные», «Установить по умолчанию»
- [ ] Шаг 4: импорт закладок/истории с дедупом и подтверждением
- [ ] Шаг 5: E2E: welcome показывается один раз, импорт из фейковой папки
- [ ] Шаг 6: тесты зелёные, аудит, коммит

### Задача 7: Автозаполнение адресов

**Файлы:**
- Создать: `scripts/address-autofill.js`, `tests/address-autofill.test.js`
- Изменить: `main.js` (хранение профилей адресов, шифрование ключом кошелька, IPC), `index.html` (кошелёк → адреса), `app.js`

**Интерфейсы:**
- `matchAddressFields(labels) -> {name?, street?, city?, zip?, country?}` (эвристика по name/autocomplete-токенам)
- IPC: `address-list/set/delete`, `address-autofill-match`, `address-autofill-apply`

- [ ] Шаг 1: тесты на сопоставление полей форм (`autocomplete="postal-code"`, русские подписи)
- [ ] Шаг 2: FAIL → реализация → PASS
- [ ] Шаг 3: хранение адресов в vault-ключе, UI в кошельке
- [ ] Шаг 4: заполнение формы в гостевой странице нативно через setter + события
- [ ] Шаг 5: E2E на локальной форме → поля заполнены
- [ ] Шаг 6: тесты зелёные, аудит, коммит

### Задача 8: Тихие вкладки и аудио-индикатор

**Файлы:**
- Изменить: `app.js` (бейдж 🔊/🔇 на вкладке, кнопка), `scripts/wcv-tabs.js` (mute), `index.html`, `styles.css`, `i18n.js`

- [ ] Шаг 1: E2E: вкладка с аудио показывает индикатор, мьют меняет иконку
- [ ] Шаг 2: FAIL
- [ ] Шаг 3: обработка `audio-state-changed`/`isCurrentlyAudible`, `setAudioMuted`, пункт контекстного меню
- [ ] Шаг 4: E2E PASS, unit зелёный
- [ ] Шаг 5: аудит + коммит

### Задача 9: «Забыть сайт»

**Файлы:**
- Изменить: `main.js` (очистка данных origin при уходе, настройка), `index.html` (панель щита: тумблер «Забывать сайт при уходе»), `app.js`

- [ ] Шаг 1: E2E: включение тумблера сохраняется в щите origin
- [ ] Шаг 2: FAIL
- [ ] Шаг 3: при закрытии последней вкладки origin или навигации в другой origin — очистка куки/хранилищ через существующий `clearSiteData`
- [ ] Шаг 4: E2E PASS, unit зелёный
- [ ] Шаг 5: аудит + коммит

### Задача 10: Финал — версия, документация, сборка

- [ ] Шаг 1: полный прогон `npm run test:unit`, `npm run e2e`, поисковый набор
- [ ] Шаг 2: обновить `README.md` и `docs/FUNCTIONAL-AUDIT.md` (итоговая запись)
- [ ] Шаг 3: поднять версию (`package.json` version + extraMetadata), собрать подписанный установщик
- [ ] Шаг 4: коммит и тег релиза

## Статус выполнения (2026-12-20)

- Задачи 1–9 выполнены и проверены: unit **182/182**, E2E **53/53**, полный 
pm test — 223/224 (единственный сбой — известный давний scripts/test-search.js, не связанный с изменениями).
- Задача 10: полный прогон и документация выполнены; версия поднята до **1.2.139**; подписанный установщик собран: `release/MIX Browser Setup 1.2.139.exe` (+ portable, blockmap, latest.yml), подписи `Valid`.
- Релиз v1.2.139 опубликован на GitHub. Из-за нестабильной сети загрузка Windows-установщика (136 МБ) не прошла (повторные попытки 21–22.12: соединение принудительно закрывается на отправке), поэтому `latest.yml` удалён из релиза, чтобы автообновление не ссылалось на отсутствующий файл; в релизе есть подписанный portable и собранные CI Linux/macOS/Android-ассеты. Это единственный невыполненный шаг плана, заблокированный внешним фактором (сеть).
- Сознательно вне цели остаются сервисы Brave, которым нужна чужая инфраструктура: Rewards/BAT, VPN/Firewall, Talk, Leo, криптокошелёк.
