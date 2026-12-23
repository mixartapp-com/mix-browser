/*
 * MIX Browser i18n.
 * Переводит интерфейс оболочки по каталогу строк: исходный русский текст → English.
 * Работает поверх готового DOM (в т.ч. динамически отрисованных панелей) через
 * MutationObserver, поэтому не требует переписывать каждый вызов рендера.
 */
(function () {
  'use strict';

  var CATALOG = {
    en: {
      // --- Тулбар / навигация ---
      'Назад': 'Back',
      'Назад (Alt+←)': 'Back (Alt+←)',
      'Вперёд': 'Forward',
      'Вперёд (Alt+→)': 'Forward (Alt+→)',
      'Обновить': 'Reload',
      'Обновить (Ctrl+R)': 'Reload (Ctrl+R)',
      'Обновить страницу': 'Reload page',
      'Перейти': 'Go',
      'Перейти (Enter)': 'Go (Enter)',
      'Перейти (в адресной строке)': 'Go (in the address bar)',
      'Адресная строка': 'Address bar',
      'Адресная строка (Zen-режим)': 'Address bar (Zen mode)',
      'Адресная строка — введите URL или поисковый запрос': 'Address bar — enter a URL or search query',
      'Введите адрес или поиск': 'Enter address or search',
      'Введите адрес, поиск или URL': 'Enter address, search or URL',
      'Очистить адресную строку': 'Clear address bar',
      'Открыть поиск': 'Open search',
      'Новая вкладка': 'New tab',
      'Новое окно': 'New window',
      'Новое окно инкогнито': 'New incognito window',
      'Гостевое окно (инкогнито)': 'Guest window (incognito)',
      'Окно с Tor': 'Tor window',
      'Сменить тему': 'Toggle theme',
      'Закрыть окно': 'Close window',
      'Меню': 'Menu',
      'Меню браузера': 'Browser menu',
      'Диагностика': 'Diagnostics',
      'Endpoint отправки отчётов о падениях': 'Crash report upload endpoint',
      'Пусто — отчёты только локально': 'Empty — reports stay local',
      'Обновить список': 'Refresh list',
      'Открыть папку': 'Open folder',
      'Падений не зафиксировано': 'No crashes recorded',
      'Рабочие пространства': 'Workspaces',
      'Сохранить текущее как пространство': 'Save current as workspace',
      'Название рабочего пространства:': 'Workspace name:',
      'Нет сохранённых': 'None saved',
      'Пространство': 'Workspace',
      'Новое окно (два окна с табами)': 'New window (two tabbed windows)',
      'Закрыть вкладку': 'Close tab',
      'Закрыть текущую вкладку': 'Close current tab',
      'Закрыть остальные вкладки': 'Close other tabs',
      'Дублировать вкладку': 'Duplicate tab',
      'Закрепить вкладку': 'Pin tab',
      'Усыпить / разбудить вкладку': 'Sleep / wake tab',
      'Создать группу из вкладки': 'Create group from tab',
      'Убрать из группы': 'Remove from group',
      'Открыть в разделённом экране': 'Open in split view',
      'Закрыть разделённый экран': 'Close split view',
      'Разделённый экран': 'Split view',
      'Название группы:': 'Group name:',
      'Группа': 'Group',
      'Удалить группу': 'Delete group',
      'Вкладка спит': 'Tab is sleeping',
      'Новая вкладка (Ctrl+T)': 'New tab (Ctrl+T)',
      'Открыть в новом окне': 'Open in new window',
      'Открыть инкогнито (новое окно)': 'Open incognito (new window)',
      'Переместить в новое окно': 'Move to new window',
      'Скопировать URL': 'Copy URL',
      'Добавить в закладки': 'Add bookmark',
      'Добавить/убрать закладку': 'Add/remove bookmark',
      'Показать только закреплённые': 'Show only pinned',
      'Выключить звук': 'Mute',
      'Включить звук': 'Unmute',
      'Открыть домашнюю страницу': 'Open homepage',
      'Сохранить PDF как файл': 'Save PDF as file',
      'Открыть PDF в системном браузере': 'Open PDF in system browser',
      'Открыть в новой вкладке': 'Open in new tab',
      'Открыть в текущей вкладке': 'Open in current tab',
      'Удалить закладку': 'Delete bookmark',
      'Панель закладок': 'Bookmarks bar',
      'Показать или скрыть панель закладок': 'Show or hide the bookmarks bar',

      // --- Вкладки / панели ---
      'Открытые вкладки': 'Open tabs',
      'Поиск по вкладкам': 'Search tabs',
      'Поиск по вкладкам…': 'Search tabs…',
      'Поиск по открытым вкладкам': 'Search open tabs',
      'Нет подходящих вкладок': 'No matching tabs',
      'Следующая вкладка': 'Next tab',
      'Предыдущая вкладка': 'Previous tab',
      'Восстановить закрытую вкладку': 'Reopen closed tab',
      'Недавно закрытые': 'Recently closed',
      'Сохранённые сессии': 'Saved sessions',
      'Сохранить текущие': 'Save current',
      'Название сессии:': 'Session name:',
      'Нет сохранённых сессий': 'No saved sessions',
      'Сессия': 'Session',
      'Сессия сохранена': 'Session saved',
      'Нет вкладок для сохранения': 'No tabs to save',
      'Открыть сессию': 'Open session',
      'Удалить сессию': 'Delete session',
      'Открыть': 'Open',
      'Удалить': 'Delete',
      'Убрать из списка': 'Remove from list',
      'Плотность табов': 'Tab density',
      'Вертикальные вкладки': 'Vertical tabs',
      'Док-режим панелей': 'Dock panels',
      'Боковая панель': 'Sidebar',
      'Вертикальная панель быстрого доступа к закладкам, истории, загрузкам и кошельку': 'Vertical quick-access panel for bookmarks, history, downloads and wallet',
      'Свернуть боковую панель': 'Collapse sidebar',
      'Панели закладок, истории и загрузок сжимают страницу, а не накрывают её': 'Bookmarks, history and downloads panels shrink the page instead of covering it',
      'Эксперимент: вкладки на WebContentsView': 'Experiment: WebContentsView tabs',
      'Новая архитектура вкладок (фаза 1). Может быть нестабильной; применяется к новым вкладкам.': 'New tab architecture (phase 1). May be unstable; applies to new tabs.',
      'Новая архитектура вкладок (WebContentsView)': 'New tab architecture (WebContentsView)',
      'Выключите при проблемах — вернётся старый движок на новых вкладках.': 'Turn off if something breaks — new tabs fall back to the old engine.',
      'Список вкладок слева вместо строки сверху': 'Tab list on the left instead of a top row',
      'Компактный': 'Compact',
      'Комфортный': 'Comfortable',
      'Просторный': 'Spacious',

      // --- Панели / функции ---
      'История': 'History',
      'История (Ctrl+Shift+H)': 'History (Ctrl+Shift+H)',
      'История — стереть всю браузерную историю': 'History — erase all browsing history',
      'Поиск в истории': 'Search history',
      'Поиск в истории…': 'Search history…',
      'Закладки': 'Bookmarks',
      'Закладки (Ctrl+D)': 'Bookmarks (Ctrl+D)',
      'Закладки — удалить все закладки и папки': 'Bookmarks — delete all bookmarks and folders',
      'Поиск в закладках': 'Search bookmarks',
      'Поиск в закладках…': 'Search bookmarks…',
      'Загрузки': 'Downloads',
      'Загрузки (Ctrl+Shift+J)': 'Downloads (Ctrl+Shift+J)',
      'Загрузки — очистить список завершённых загрузок': 'Downloads — clear completed downloads',
      'Очистить завершённые': 'Clear completed',
      'Пароли': 'Passwords',
      'Кошелёк и пароли': 'Wallet & passwords',
      'Адреса': 'Addresses',
      'Добавить адрес': 'Add address',
      'Название (например, Дом)': 'Label (e.g. Home)',
      'Имя и фамилия': 'Full name',
      'Улица, дом, квартира': 'Street, house, apartment',
      'Город': 'City',
      'Регион/область': 'State/region',
      'Индекс': 'ZIP/postal code',
      'Страна': 'Country',
      'Телефон': 'Phone',
      'Включить звук': 'Unmute',
      'Выключить звук': 'Mute',
      'Звук приглушён': 'Muted',
      'Воспроизводится': 'Playing',
      'Заметки': 'Notes',
      'Добавить заметку': 'Add note',
      'Одноразовые коды': 'One-time codes',
      'Добавить TOTP': 'Add TOTP',
      'Сервис': 'Service',
      'Аккаунт': 'Account',
      'Секрет (base32)': 'Secret (base32)',
      'Нет одноразовых кодов': 'No one-time codes',
      'Доступны после разблокировки master-пароля': 'Available after unlocking the master password',
      'Скопировать код': 'Copy code',
      'Изменить': 'Edit',
      'Код скопирован': 'Code copied',
      'Обновить список': 'Refresh list',
      'Заметка': 'Note',
      'Текст заметки': 'Note text',
      'Нет заметок': 'No notes',
      'Заметки шифруются и доступны после разблокировки master-пароля': 'Notes are encrypted and available after unlocking the master password',
      'Открыть заметку': 'Open note',
      'Удалить заметку': 'Delete note',
      'Пароли (Ctrl+Shift+L)': 'Passwords (Ctrl+Shift+L)',
      'Пароли — удалить все сохранённые пароли': 'Passwords — delete all saved passwords',
      'Книги, история, пароли…': 'Bookmarks, history, passwords…',
      'Поиск по данным': 'Search data',
      'Поиск по данным пользователя (Ctrl+Shift+F)': 'Search user data (Ctrl+Shift+F)',
      'Комбинации клавиш': 'Keyboard shortcuts',
      'Комбинации клавиш (Ctrl+/)': 'Keyboard shortcuts (Ctrl+/)',
      'Горячие клавиши': 'Keyboard shortcuts',
      'Изменить': 'Change',
      'Нажмите…': 'Press…',
      'Сбросить': 'Reset',
      'Нажмите «Изменить», затем нужную комбинацию. Escape — отмена.': 'Click “Change”, then press the combination. Escape cancels.',
      'Фокус в адресную строку': 'Focus address bar',
      'Следующее совпадение': 'Next match',
      'Обновить без кэша': 'Reload without cache',
      'Восстановить вкладку': 'Reopen tab',
      'Вернуть закрытую вкладку': 'Reopen closed tab',
      'Печать страницы': 'Print page',
      'Переключить тему': 'Toggle theme',
      'Тёмная / светлая': 'Dark / light',
      'Показать/скрыть панель закладок': 'Show/hide bookmarks bar',
      'Усыпить остальные вкладки': 'Sleep other tabs',
      'Разделить экран': 'Split screen',
      'Сбросить масштаб': 'Reset zoom',
      'Сохранить как PDF': 'Save as PDF',
      'Новости': 'News',
      'Плейлист': 'Playlist',
      'Добавить в плейлист': 'Add to playlist',
      'Добавить ссылку в плейлист': 'Add link to playlist',
      'Добавлено в плейлист': 'Added to playlist',
      'Не удалось добавить в плейлист': 'Could not add to playlist',
      'Плейлист пуст': 'Playlist is empty',
      'Правый клик по видео или аудио на странице → «Добавить в плейлист»': 'Right-click a video or audio on the page → “Add to playlist”',
      'Импортировать данные': 'Import data',
      'Импорт из другого браузера': 'Import from another browser',
      'Закладки и история из Chrome, Edge, Brave или Firefox, установленных на этом компьютере': 'Bookmarks and history from Chrome, Edge, Brave or Firefox installed on this computer',
      'Найти браузеры': 'Find browsers',
      'Импортировать': 'Import',
      'Ищем установленные браузеры…': 'Looking for installed browsers…',
      'Браузеры с закладками или историей не найдены': 'No browsers with bookmarks or history found',
      'Не удалось импортировать': 'Import failed',
      'Расширения': 'Extensions',
      'Добавить расширение (папка)': 'Add extension (folder)',
      'Включить': 'Enable',
      'Выключить': 'Disable',
      'Скачать из Chrome Web Store': 'Download from Chrome Web Store',
      'ID расширения из Chrome Web Store (32 буквы)': 'Chrome Web Store extension ID (32 letters)',

      // --- Настройки ---
      'Настройки': 'Settings',
      'Закрыть настройки': 'Close settings',
      'Разделы настроек': 'Settings sections',
      'Настройки (Ctrl+Shift+S)': 'Settings (Ctrl+Shift+S)',
      'Настройки MIX Browser': 'MIX Browser settings',
      'Поиск в настройках': 'Search settings',
      'Поиск в настройках…': 'Search settings…',
      'Общее': 'General',
      'Вид и ощущения': 'Look and feel',
      'Приватность': 'Privacy',
      'Забывать сайты при уходе': 'Forget sites when leaving',
      'Куки и хранилища сайта очищаются при переходе на другой сайт или закрытии вкладки': 'Site cookies and storage are cleared when you switch to another site or close the tab',
      'Забывать сайт при уходе': 'Forget site when leaving',
      'Куки и хранилища очищаются, когда вы покидаете сайт': 'Cookies and storage are cleared when you leave the site',
      'Отчёт о приватности': 'Privacy report',
      'Сколько щит заблокировал за всё время и по каким сайтам': 'What the shield blocked over time and on which sites',
      'реклама': 'ads',
      'трекеры': 'trackers',
      'Сбросить статистику': 'Reset statistics',
      'Сбросить статистику щита?': 'Reset shield statistics?',
      'Безопасность': 'Security',
      'Страница': 'Page',
      'Навигация': 'Navigation',
      'Панели и данные': 'Panels and data',
      'Профили': 'Profiles',
      'Профиль': 'Profile',
      'Тема оформления': 'Theme',
      'Тёмная': 'Dark',
      'Светлая': 'Light',
      'Русский': 'Russian',
      'Языковые пакеты…': 'Language packs…',
      'Прочитать позже': 'Read later',
      'Список чтения': 'Reading list',
      'Убрать из списка чтения': 'Remove from reading list',
      'Удалить из списка чтения': 'Remove from reading list',
      'Добавлено в список чтения': 'Added to reading list',
      'Убрано из списка чтения': 'Removed from reading list',
      'Папка языковых пакетов открыта': 'Language packs folder opened',
      'Язык интерфейса': 'Interface language',
      'Экономить память': 'Save memory',
      'Лимит памяти браузера, МБ': 'Browser memory limit, MB',
      '0 (авто)': '0 (auto)',
      '0 — авто (около 60% ОЗУ). При превышении фоновые вкладки усыпляются': '0 — auto (about 60% of RAM). Background tabs are slept when exceeded',
      'Агрессивная экономия памяти': 'Aggressive memory saving',
      'Усыплять неактивные вкладки уже через 5 минут и под давлением памяти — через минуту': 'Sleep inactive tabs after 5 minutes, and after one minute under memory pressure',
      'Усыплять неактивные вкладки через 30 минут (страница перезагрузится при возврате)': 'Sleep inactive tabs after 30 minutes (page reloads on return)',
      'Восстанавливать сессию при запуске': 'Restore session on startup',
      'Открывать вкладки последней сессии при запуске': 'Open last session tabs on startup',
      'Домашняя страница': 'Homepage',
      'Что открывать при Ctrl+T и кнопке «+»': 'What to open with Ctrl+T and the “+” button',
      'Стартовая страница (поиск и быстрый доступ)': 'Start page (search and quick access)',
      'Домашняя страница (suruuk.ru)': 'Homepage (suruuk.ru)',
      'Папка загрузок': 'Download folder',
      'Спрашивать папку для каждой загрузки': 'Ask where to save each download',
      'Сетевая приватность': 'Network privacy',
      'Проверить': 'Check',
      'Экспорт настроек': 'Export settings',
      'Сбросить настройки': 'Reset settings',
      'Проверить утечки': 'Check for breaches',
      'Пароль шифрования синхронизации (пусто — без шифрования):': 'Sync encryption password (empty — no encryption):',
      'Пароль синхронизации (если файл зашифрован):': 'Sync password (if the file is encrypted):',
      'файл зашифрован — нужен пароль': 'the file is encrypted — a password is required',
      'неверный пароль': 'wrong password',
      'зашифровано': 'encrypted',
      'Пусто — системная папка по умолчанию': 'Empty — system default folder',
      'Выбрать…': 'Choose…',
      'Изменить ширину панели вкладок': 'Resize the tab sidebar',
      'Zen-режим': 'Zen mode',
      'Zen-режим (скрыть табы, toolbar, статус-бар — F8 переключает)': 'Zen mode (hide tabs, toolbar, status bar — F8 toggles)',
      'Выйти из Zen-режима': 'Exit Zen mode',
      'Выйти из Zen-режима (F8)': 'Exit Zen mode (F8)',
      'Приватность — Привязка домена (Domain Attachment)': 'Privacy — Domain Attachment',
      'https://mix.example.com — оставьте пустым для локального file://': 'https://mix.example.com — leave empty for local file://',
      'https://example.com или about:blank': 'https://example.com or about:blank',
      'Поисковый движок': 'Search engine',
      'Поисковик': 'Search engine',
      'Движок по умолчанию': 'Default search engine',
      'Используется адресной строкой и стартовой страницей': 'Used by the address bar and the start page',
      'Свои поисковые движки': 'Custom search engines',
      'Шаблон с {query}, например https://example.com/search?q={query}': 'Template with {query}, e.g. https://example.com/search?q={query}',
      'Укажите название и шаблон с {query} (http/https)': 'Enter a name and an http(s) template containing {query}',
      'AI-ответ': 'AI answer',
      'Endpoint (OpenAI-совместимый)': 'Endpoint (OpenAI-compatible)',
      'API-ключ': 'API key',
      'Модель': 'Model',
      'Перевод страниц': 'Page translation',
      'Сервер перевода (LibreTranslate)': 'Translation server (LibreTranslate)',
      'API-ключ (если требуется)': 'API key (if required)',
      'необязательно': 'optional',
      'Переводить на': 'Translate to',
      'Українська': 'Ukrainian',
      'Текст страницы отправляется на указанный вами сервер перевода. Пока сервер не задан, перевод выключен.': 'Page text is sent to the translation server you specify. Translation stays off until a server is set.',
      'Перевести страницу': 'Translate page',
      'Вернуть оригинал': 'Restore original',
      'Перевод не настроен': 'Translation is not configured',
      'Укажите сервер в Настройках → Перевод страниц': 'Set a server in Settings → Page translation',
      'Нечего переводить': 'Nothing to translate',
      'Ошибка перевода': 'Translation error',
      'Оригинал восстановлен': 'Original restored',
      'Подсказки поиска в адресной строке': 'Search suggestions in the address bar',
      'Запросы идут на ваш MIX Search, а не в Google': 'Queries go to your MIX Search, not Google',
      'Регион поиска': 'Search region',
      'Безопасный поиск': 'Safe search',
      'Строгий': 'Strict',
      'Умеренный': 'Moderate',
      'Выкл.': 'Off',
      'Россия (RU)': 'Russia (RU)',
      'Украина (UA)': 'Ukraine (UA)',
      'Казахстан (KZ)': 'Kazakhstan (KZ)',
      'Мир': 'World',
      'DoH-провайдер (применяется после перезапуска)': 'DoH provider (applies after restart)',
      'Авто (системный DNS)': 'Auto (system DNS)',
      'Принудительный HTTPS': 'Force HTTPS',
      'Предупреждать перед HTTP': 'Warn before HTTP',
      'Показывать предупреждение вместо автоматического перехода на HTTPS': 'Show a warning instead of automatically upgrading to HTTPS',
      'Соединение не защищено': 'Connection is not secure',
      'Перейти на HTTPS': 'Go to HTTPS',
      'Продолжить по HTTP': 'Continue over HTTP',
      'Блокировка рекламы (Brave-стиль)': 'Ad blocking (Brave-style)',
      'Блокировка трекеров': 'Tracker blocking',
      'Блокировать сторонние куки (noCookies)': 'Block third-party cookies (noCookies)',
      'Не сохранять куки вообще (noCookies)': 'Do not save cookies at all (noCookies)',
      'Блокировать сторонние куки': 'Block third-party cookies',
      'Не применяется на страницах входа/OAuth': 'Not applied on sign-in/OAuth pages',
      'Контейнеры вкладок': 'Tab containers',
      'Щит': 'Shields',
      'Щит: блокировка рекламы, трекеров и кук для этого сайта': 'Shields: ad, tracker and cookie blocking for this site',
      'Щит для сайта': 'Shields for this site',
      'Режим кук для сайта': 'Cookie mode for this site',
      'Блокировка рекламы': 'Ad blocking',
      'Блокировка скриптов': 'Script blocking',
      'Ломает часть сайтов': 'Breaks some sites',
      'Фингерпринт-защита': 'Fingerprint protection',
      'HTTPS-апгрейд': 'HTTPS upgrade',
      'По настройкам браузера': 'Use browser settings',
      'Разрешить все': 'Allow all',
      'Блокировать сторонние': 'Block third-party',
      'Блокировать все': 'Block all',
      'Сбросить для сайта': 'Reset for this site',
      'Обновить списки': 'Update lists',
      'Аннотировать PDF (страница → пометки)': 'Annotate PDF (page → markup)',
      'Перевод': 'Translation',
      'Перевод выделенного текста': 'Selected text translation',
      'Закрыть перевод': 'Close translation',
      'Автозаполнение паролей': 'Password autofill',
      'Подставлять сохранённые логин/пароль в формы входа (только при разблокированном хранилище)': 'Fill saved username/password into sign-in forms (only when the vault is unlocked)',
      'Сессии вкладок': 'Tab sessions',
      'Название сессии, например Утро': 'Session name, e.g. Morning',
      'Сохранить текущие вкладки': 'Save current tabs',
      'Набор вкладок (с контейнерами и Tor-режимом) можно открыть одной кнопкой позже.': 'A set of tabs (with containers and Tor mode) can be reopened later with one click.',
      'Обновить расширения': 'Update extensions',
      'Автообновление расширений': 'Auto-update extensions',
      'Проверка Chrome Web Store при старте': 'Chrome Web Store check at startup',
      'Редактор скриншота': 'Screenshot editor',
      'Цвет пометки': 'Annotation color',
      '▭ Прямоугольник': '▭ Rectangle',
      '↗ Стрелка': '↗ Arrow',
      'T Текст': 'T Text',
      '✂ Обрезка': '✂ Crop',
      '↶ Отменить': '↶ Undo',
      'Копировать': 'Copy',
      'Аналитика': 'Analytics',
      'Топ запросов': 'Top queries',
      'Пустые выдачи': 'Empty results',
      'Публичный перевод без своего сервера': 'Public translation without your own server',
      'Если сервер перевода не задан, текст уходит в бесплатный публичный API (MyMemory). Выключите, чтобы текст не покидал устройство.': 'If no translation server is set, text goes to a free public API (MyMemory). Turn off to keep text on your device.',
      'Текст страницы отправляется на указанный вами сервер перевода или в публичный API (см. выше).': 'Page text is sent to your translation server or to the public API (see above).',
      'Фоновая синхронизация': 'Background sync',
      'WebDAV по расписанию: объединение закладок, истории и поиска без удалений; настройки не перезаписываются': 'Scheduled WebDAV: merges bookmarks, history and searches without deletions; settings are not overwritten',
      'Интервал синхронизации': 'Sync interval',
      '5 минут': '5 minutes',
      '15 минут': '15 minutes',
      '30 минут': '30 minutes',
      '1 час': '1 hour',
      'Пароль синхронизации': 'Sync passphrase',
      'Хранится зашифрованным в системе; нужен для шифрования бандла': 'Stored encrypted by the OS; used to encrypt the bundle',
      'Синхронизировать сейчас': 'Sync now',
      'Диспетчер задач': 'Task manager',
      'Вкладка': 'Tab',
      'Процессор': 'CPU',
      'Память': 'Memory',
      'Агрессивный режим': 'Aggressive mode',
      'Сторонние ping/CSP-репорты, чистка меток везде': 'Third-party ping/CSP reports, strips tracking params everywhere',
      'Заблокировать элемент': 'Block element',
      'Пользовательские фильтры': 'Custom filters',
      'Свои правила блокировки': 'Your blocking rules',
      'Синтаксис Adblock Plus: ||ads.example.com^, ##.banner, @@исключение. Применяются вместе с EasyList.': 'Adblock Plus syntax: ||ads.example.com^, ##.banner, @@exception. Applied together with EasyList.',
      'Отдельные сессии с куками: несколько входов в одни сервисы одновременно, без переключения профиля. Вкладка в контейнере — из меню кнопки «+» (правый клик) или меню вкладки.': 'Separate cookie sessions: sign in to the same services multiple times at once, without switching profiles. Open a tab in a container from the “+” button menu (right-click) or the tab menu.',
      'Название, например Работа': 'Name, e.g. Work',
      'Цвет контейнера': 'Container color',
      'Добавить контейнер': 'Add container',
      'Нет контейнеров.': 'No containers.',
      'Название контейнера': 'Container name',
      'Удалить контейнер': 'Delete container',
      'Без контейнера': 'No container',
      'Новая обычная вкладка': 'New regular tab',
      'Страница входа в аккаунт. Если провайдер пишет «This browser or app may not be secure», откройте её в системном браузере.': 'Sign-in page. If the provider says “This browser or app may not be secure”, open it in your system browser.',
      'Открыть в системном браузере': 'Open in system browser',
      'Закрыть подсказку': 'Dismiss hint',
      'Подменять User-Agent на современный Chrome': 'Spoof a modern Chrome User-Agent',
      'Защита от отпечатка': 'Fingerprint protection',
      'Детерминированный шум для canvas/audio/WebGL и нормализация navigator. Strict может ломать сайты; для сайта переопределяется в панели щита.': 'Deterministic noise for canvas/audio/WebGL and navigator normalization. Strict may break sites; override per site in the shields panel.',
      'Выключена': 'Off',
      'Стандартная': 'Standard',
      'Строгая': 'Strict',
      'Чистый вход (OAuth-совместимость)': 'Clean sign-in (OAuth compatibility)',
      'Document-start window.chrome/userAgentData для всех вкладок, а на страницах входа Google/Яндекс/VK/Mail.ru и др. — без фингерпринт-подмен, блокировок и срезки кук; OAuth-попапы открываются отдельным окном. Убирает ошибку «This browser or app may not be secure». Применяется к новым вкладкам.': 'Document-start window.chrome/userAgentData shim for all tabs; on Google/Yandex/VK/Mail.ru and other sign-in pages — no fingerprint spoofing, blocking or cookie stripping; OAuth popups open in a separate window. Fixes “This browser or app may not be secure”. Applies to new tabs.',
      'Помогает сайтам, которые блокируют устаревший Chromium. Применяется после перезагрузки страниц.': 'Helps with sites that block older Chromium. Applies after reloading pages.',
      'Удалять рекламные метки из ссылок': 'Strip tracking parameters from links',
      'utm_*, fbclid, gclid и подобные': 'utm_*, fbclid, gclid and similar',
      'Do Not Track (dnt) — сигнализировать сайтам об отказе от отслеживания': 'Do Not Track (dnt) — ask sites not to track you',
      'Профиль приватности': 'Privacy profile',
      'Стандартный или строгий набор настроек; «Свой» сохраняет ручные переключатели ниже': 'Standard or strict preset; “Custom” keeps the manual toggles below',
      'Стандартный': 'Standard',
      'Свой': 'Custom',
      'Политика Referrer': 'Referrer policy',
      'Строгий режим обрезает referrer до домена на чужих сайтах': 'Strict mode trims the referrer to the domain on third-party sites',
      'По умолчанию': 'Default',
      'Строгий (только домен)': 'Strict (domain only)',
      'Не отправлять': 'Never send',
      'Анонимизировать IP (anonymizeIP)': 'Anonymize IP (anonymizeIP)',
      'Очищать при выходе': 'Clear on exit',
      'Удалить куки, кэш, историю и сессию при закрытии браузера': 'Delete cookies, cache, history and session when the browser closes',
      'Что очищать при выходе': 'What to clear on exit',
      'Категории для «Очищать при выходе»': 'Categories for “Clear on exit”',
      'Куки': 'Cookies',
      'Кэш': 'Cache',
      'Данные сайтов': 'Site data',
      'Поисковая история': 'Search history',
      'Сегодня': 'Today',
      'Вчера': 'Yesterday',
      'Последние 7 дней': 'Last 7 days',
      'Последние 30 дней': 'Last 30 days',
      'Старше': 'Older',
      'Удалить период': 'Delete period',
      'Tor-шифрование': 'Tor encryption',
      'Tor недоступен': 'Tor unavailable',
      'Tor включён': 'Tor enabled',
      'Tor выключен': 'Tor disabled',
      'Tor-прокси недоступен': 'Tor proxy is unavailable',
      'Запустите Tor (9050) или Tor Browser (9150) и укажите порт в Настройках': 'Start Tor (9050) or Tor Browser (9150) and set the port in Settings',
      'Трафик идёт через Tor': 'Traffic goes through Tor',
      'Трафик идёт через Tor (поиску нужен перезапуск)': 'Traffic goes through Tor (search needs a restart)',
      'Обычное соединение': 'Direct connection',
      '🧅 Tor включён': '🧅 Tor enabled',
      'Tor-шифрование (маршрутизация через сеть Tor)': 'Tor encryption (route through the Tor network)',
      'Прокси Tor (host:port)': 'Tor proxy (host:port)',
      'Пример: 127.0.0.1:9150 (Tor Browser), 127.0.0.1:9050 (standalone Tor)': 'Example: 127.0.0.1:9150 (Tor Browser), 127.0.0.1:9050 (standalone Tor)',
      'Требует Tor: Windows — Tor Browser (9150), Linux — tor (9050)': 'Requires Tor: Windows — Tor Browser (9150), Linux — tor (9050)',
      'Прокси': 'Proxy',
      'Режим маршрутизации трафика для всех вкладок': 'Traffic routing mode for all tabs',
      'Прямое соединение': 'Direct connection',
      'Системный прокси': 'System proxy',
      'Tor (SOCKS5)': 'Tor (SOCKS5)',
      'Пользовательский прокси': 'Custom proxy',
      'Протокол прокси': 'Proxy protocol',
      'HTTP, HTTPS или SOCKS5': 'HTTP, HTTPS or SOCKS5',
      'Хост прокси': 'Proxy host',
      'Без схемы и порта, например proxy.example.com': 'Without scheme or port, e.g. proxy.example.com',
      'Порт прокси': 'Proxy port',
      'Обход прокси': 'Proxy bypass',
      'Хосты без прокси через «;», например localhost; *.local': 'Hosts bypassing the proxy, separated by ";", e.g. localhost; *.local',
      'Имя пользователя прокси': 'Proxy username',
      'Пароль прокси': 'Proxy password',
      'Хранится зашифрованным ОС (safeStorage)': 'Stored encrypted by the OS (safeStorage)',
      'Сбросить сохранённый пароль прокси': 'Reset saved proxy password',
      'сохранён — оставьте пустым, чтобы не менять': 'saved — leave empty to keep',
      'Кнопка на панели (Tor-шифрование)': 'Toolbar button (Tor encryption)',
      'Разрешения сайтов': 'Site permissions',
      'Выданные разрешения (per-site); default deny; fullscreen всегда разрешён. Отзыв удаляет право.': 'Granted permissions (per-site); default deny; fullscreen is always allowed. Revoking removes the permission.',
      'Отозвать все': 'Revoke all',
      'Импорт/Экспорт': 'Import/Export',
      'Синхронизация профиля': 'Profile sync',
      'Папка синхронизации': 'Sync folder',
      'WebDAV пользователь': 'WebDAV user',
      'WebDAV пароль': 'WebDAV password',
      'Загрузить на сервер': 'Upload to server',
      'Скачать с сервера': 'Download from server',
      'укажите WebDAV URL': 'set the WebDAV URL',
      'Общая папка (OneDrive, Диск, Dropbox, сетевая) для переноса профиля': 'Shared folder (OneDrive, Drive, Dropbox, network) to move the profile',
      'Экспорт': 'Export',
      'Экспорт JSON': 'Export JSON',
      'Экспорт CSV': 'Export CSV',
      'Импорт': 'Import',
      'Проверить обновления': 'Check for updates',
      'Сохранить': 'Save',
      'Отмена': 'Cancel',
      'Создать': 'Create',
      'Название нового профиля': 'New profile name',
      'У каждого профиля свои настройки, куки, история, закладки и пароли. Переключение перезапускает браузер.': 'Each profile has its own settings, cookies, history, bookmarks and passwords. Switching restarts the browser.',
      'Переключить': 'Switch',
      'Не удалось загрузить профили': 'Could not load profiles',
      '(текущий)': '(current)',
      'Новое имя профиля': 'New profile name',
      'Переименовать профиль': 'Rename profile',
      'Удалить профиль': 'Delete profile',

      // --- Менеджер паролей ---
      'Master-пароль': 'Master password',
      '🔒 Master-пароль (блокировка менеджера)': '🔒 Master password (manager lock)',
      '🔑 Заполнить': '🔑 Fill',
      'Сгенерировать': 'Generate',
      'Задать master': 'Set master',
      'Разблокировать': 'Unlock',
      'Заблокировать': 'Lock',
      'Снять master': 'Remove master',

      // --- Печать / страница ---
      'Печать': 'Print',
      'Печать (Ctrl+P)': 'Print (Ctrl+P)',
      'Скриншот страницы': 'Screenshot page',
      'Скриншот области': 'Screenshot area',
      'Скриншоты страницы / области': 'Page / area screenshots',
      'Сжать данные': 'Compress data',
      'Сжать данные (скриншоты, PDF)': 'Compress data (screenshots, PDF)',
      'Добавить': 'Add',
      'Esc — скрыть · ⌨ — показать/скрыть': 'Esc — hide · ⌨ — show/hide',
      'MIX Browser — Приватный браузер с Tor': 'MIX Browser — Private browser with Tor',

      // --- Стартовая страница start.html ---
      'Новая вкладка — MIX Browser': 'New tab — MIX Browser',
      'Переключить тему': 'Toggle theme',
      'Светлая / тёмная тема': 'Light / dark theme',
      'приватная новая вкладка': 'private new tab',
      'Что будем искать?': 'What are we looking for?',
      'Поиск идёт через ваш MIX Search. Запросы не привязываются к профилю.': 'Search goes through your MIX Search. Queries are not tied to a profile.',
      'Поиск в интернете или адрес сайта…': 'Search the web or enter a site address…',
      'Поисковый запрос': 'Search query',
      'Найти': 'Search',
      'Приватность MIX': 'MIX privacy',
      'Никаких трекеров': 'No trackers',
      'Только HTTPS': 'HTTPS only',
      'Запрос не сохраняется': 'Query is not saved',
      'Подсказки по операторам': 'Search operator hints',
      'только сайт': 'site only',
      'формат': 'file type',
      'путь': 'path',
      'исключить слово': 'exclude a word',
      'точная фраза': 'exact phrase',
      'источник': 'source',
      'Быстрый доступ': 'Quick access',
      'Популярное': 'Popular',
      'Популярное сейчас': 'Trending now',
      'Статистика приватности': 'Privacy stats',
      'заблокировано рекламы и трекеров': 'ads and trackers blocked',
      'трафика сэкономлено': 'bandwidth saved',
      'времени сэкономлено': 'time saved',
      'MIX Browser · MIX Search · приватный поиск без отслеживания': 'MIX Browser · MIX Search · private search without tracking',
      'Добавить сайт': 'Add site',
      'Ссылка появится в «Быстром доступе» на этой странице.': 'The link will appear in Quick access on this page.',
      'Адрес': 'Address',
      'Название': 'Name',
      'Необязательно': 'Optional',
      'Убрать': 'Remove',
      'Режим чтения': 'Reader mode',
      'Режим чтения (скрыть навигацию и боковки, увеличить шрифт)': 'Reader mode (hide navigation and sidebars, enlarge text)',
      'Масштаб': 'Zoom',
      'Масштаб страницы': 'Page zoom',
      'Масштаб страницы, %': 'Page zoom, %',
      'Масштаб страницы: Ctrl + / Ctrl - / Ctrl 0': 'Page zoom: Ctrl + / Ctrl - / Ctrl 0',
      'Масштаб: больше / меньше / норма': 'Zoom: in / out / reset',
      'Запоминается отдельно для каждого сайта': 'Remembered separately for each site',
      'Увеличить масштаб': 'Zoom in',
      'Уменьшить масштаб': 'Zoom out',
      'Сбросить масштаб до 100%': 'Reset zoom to 100%',
      'Найти на странице': 'Find on page',
      'Найти на странице (Ctrl+F)': 'Find on page (Ctrl+F)',
      'Поиск на странице': 'Find on page',
      'Дальше (F3)': 'Next (F3)',
      'Дальше / предыдущее': 'Next / previous',
      'Предыдущее (Shift+F3)': 'Previous (Shift+F3)',
      'Следующее совпадение (F3)': 'Next match (F3)',
      'Предыдущее совпадение (Shift+F3)': 'Previous match (Shift+F3)',
      'Регистр (Aa)': 'Case (Aa)',
      'Переключить учёт регистра': 'Toggle case sensitivity',
      'Закрыть поиск (Esc)': 'Close search (Esc)',
      'Закрыть (Esc)': 'Close (Esc)',
      'Скрыть': 'Hide',
      'Скрыть (Esc)': 'Hide (Esc)',
      'Закрыть панель': 'Close panel',
      'Закрыть': 'Close',

      // --- Очистка данных ---
      'Очистить данные': 'Clear data',
      'Очистить данные браузера': 'Clear browser data',
      'Вкладки — закрыть все вкладки': 'Tabs — close all tabs',
      'История — стереть всю браузерную историю': 'History — erase all browsing history',
      'Куки и хранилища — куки, localStorage, sessionStorage, кэш сессий': 'Cookies and storage — cookies, localStorage, sessionStorage, session cache',
      'Пароли — удалить все сохранённые пароли': 'Passwords — delete all saved passwords',
      'Сессия — сбросить восстановление сессии': 'Session — reset session restore',
      'Закладки — удалить все закладки и папки': 'Bookmarks — delete all bookmarks and folders',
      'Загрузки — очистить список завершённых загрузок': 'Downloads — clear completed downloads',
      'Поисковая история — стереть запросы': 'Search history — erase queries',
      'Очистить': 'Clear',

      // --- Безопасность соединения ---
      'Безопасность соединения': 'Connection security',
      'Информация о сайте': 'Site information',
      'Информация о сайте и безопасность': 'Site information and security',
      'Разрешения для сайта': 'Site permissions',
      'Очистить данные сайта': 'Clear site data',
      'Отозвать разрешения': 'Revoke permissions',
      'Для этого адреса разрешения недоступны': 'Permissions are not available for this address',
      'Загрузка…': 'Loading…',
      'Внутренняя страница MIX': 'MIX internal page',
      'Соединение не защищено (HTTP)': 'Connection is not secure (HTTP)',
      'Tor-соединение': 'Tor connection',
      'Защищённое HTTPS-соединение': 'Secure HTTPS connection',
      'Разрешения отозваны': 'Permissions revoked',
      '🧹 Данные сайта очищены': '🧹 Site data cleared',
      'Уведомления': 'Notifications',
      'Геолокация': 'Location',
      'Камера и микрофон': 'Camera and microphone',
      'Буфер обмена (чтение)': 'Clipboard (read)',
      'Буфер обмена (запись)': 'Clipboard (write)',
      'Захват указателя': 'Pointer lock',
      'Последовательный порт': 'Serial port',
      'HID-устройства': 'HID devices',
      'Захват экрана': 'Screen capture',
      'Определение простоя': 'Idle detection',
      'Управление окнами': 'Window management',
      'Открытие внешних приложений': 'Open external apps',
      'Хост': 'Host',
      'Протокол': 'Protocol',
      'Сертификат — субжект': 'Certificate — subject',
      'Сертификат — издатель': 'Certificate — issuer',
      'Сертификат — серийный номер': 'Certificate — serial number',
      'Сертификат — валиден с': 'Certificate — valid from',
      'Сертификат — валиден до': 'Certificate — valid until',
      'Сертификат — SAN': 'Certificate — SAN',

      // --- Стартовое окно ---
      'Добро пожаловать в MIX Browser': 'Welcome to MIX Browser',
      'Приватный браузер с собственным поисковым движком, блокировкой рекламы и Tor-шифрованием.': 'Private browser with its own search engine, ad blocking and Tor encryption.',
      'Приватный браузер с блокировкой рекламы, собственным поисковиком и Tor-шифрованием': 'Private browser with ad blocking, its own search engine and Tor encryption',
      'Табы — переключение, закрепление, перетаскивание': 'Tabs — switch, pin, drag',
      'F12 — переключение DevTools': 'F12 — toggle DevTools',
      '⭐ в адресной строке — добавление в закладки': '⭐ in the address bar adds a bookmark',
      'Адресная строка — введите URL или поисковый запрос': 'Address bar — enter a URL or search query',
      'Zen-адресная строка': 'Zen address bar',
      'Zen-режим': 'Zen mode',

      // --- Статус / индикаторы ---
      'Реклама': 'Ads',
      'Трекеры': 'Trackers',
      'Звук (предупреждение)': 'Sound (warning)',
      'Посмотреть блокировку рекламы': 'View ad blocking',
      'Посмотреть блокировку трекеров': 'View tracker blocking',

      // --- Пустые состояния / загрузки ---
      'Загрузка': 'Loading',
      'Пауза': 'Paused',
      'Завершено': 'Completed',
      'Ошибка': 'Error',
      'Не удалось открыть страницу': 'Could not open the page',
      'Повторить': 'Retry',
      'Домашняя страница': 'Homepage',
      'Ошибка загрузки': 'Load error',
      'Попробуйте позже': 'Try again later',
      'Нет истории': 'No history',
      'Нет загрузок': 'No downloads',
      'Нет закладок': 'No bookmarks',
      'Папка пуста': 'Folder is empty',
      'Папка': 'Folder',
      'Сильный': 'Strong',
      'Средний': 'Medium',
      'Слабый': 'Weak',
      'Только что': 'Just now',
      'Проверяем…': 'Checking…',
      'Проверка…': 'Checking…',
      'Проверьте соединение': 'Check your connection',
      '✅ У вас последняя версия': '✅ You have the latest version',
      '⚠️ Не удалось проверить обновления': '⚠️ Could not check for updates',
      '✅ Установщик загружен': '✅ Installer downloaded',
      'Открыта страница загрузки': 'Download page opened',
      '⚠️ Не удалось скачать обновление': '⚠️ Could not download the update',
      'Нажмите «Установить» в диалоге': 'Click “Install” in the dialog',
      'Настройки → Проверить обновления': 'Settings → Check for updates',
      'Открываем страницу загрузки': 'Opening the download page',
      '✅ Загрузка завершена': '✅ Download complete',
      '❌ Ошибка загрузки': '❌ Download failed',
      '⭐ Добавлено в закладки': '⭐ Bookmark added',
      '🔑 Заполнено': '🔑 Filled',
      '⚠️ Поле пароля не найдено': '⚠️ Password field not found',
      '📷 Скриншот сохранён': '📷 Screenshot saved',
      '❌ Не удалось сжать данные': '❌ Could not compress data',
    },
  };

  var PATTERNS = {
    en: [
      [/^(\d+) посещений$/, '$1 visits'],
      [/^(\d+) вкладок$/, '$1 tabs'],
      [/^(\d+) мин назад$/, '$1 min ago'],
      [/^(\d+) час назад$/, '$1 hour ago'],
      [/^(\d+) дн назад$/, '$1 days ago'],
      [/^Скачивание… (\d+)%$/, 'Downloading… $1%'],
      [/^⬆️ Доступна версия (.+)$/, '⬆️ Version $1 available'],
      [/^⬆️ Доступно обновление (.+)$/, '⬆️ Update $1 available'],
      [/^📦 Сжато: (\d+) файлов$/, '📦 Compressed: $1 files'],
      [/^Скачиваем (.+)$/, 'Downloading $1'],
      [/^Не удалось загрузить (.+)$/, 'Could not load $1'],
    ],
  };

  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  var LANGUAGE_NAMES = { ru: 'Русский', en: 'English' };
  var SKIP_SELECTOR = 'script, style, code, pre, textarea, [data-no-i18n]';

  // Пользовательские языковые пакеты (lang-packs/*.json) добавляются сюда.
  function registerCatalog(code, catalog, name) {
    var c = String(code || '').toLowerCase();
    if (!/^[a-z]{2,8}(-[a-z0-9]{2,8})?$/.test(c) || c === 'ru') return false;
    if (!catalog || typeof catalog !== 'object') return false;
    var merged = CATALOG[c] || {};
    var n = 0;
    for (var k in catalog) {
      if (Object.prototype.hasOwnProperty.call(catalog, k) && typeof catalog[k] === 'string') { merged[k] = catalog[k]; n++; }
    }
    if (!n) return false;
    CATALOG[c] = merged;
    LANGUAGE_NAMES[c] = String(name || c).slice(0, 40);
    return true;
  }

  function languages() {
    return Object.keys(LANGUAGE_NAMES).map(function (code) { return { code: code, name: LANGUAGE_NAMES[code] }; });
  }
  var lang = 'ru';
  var observer = null;
  var titleOrig = null;

  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

  function translate(value) {
    var key = norm(value);
    if (!key) return value;
    var cat = CATALOG[lang];
    if (cat && Object.prototype.hasOwnProperty.call(cat, key)) return cat[key];
    var pats = PATTERNS[lang] || [];
    for (var i = 0; i < pats.length; i++) {
      if (pats[i][0].test(key)) return key.replace(pats[i][0], pats[i][1]);
    }
    return value;
  }

  function skipped(el) {
    try { return !!(el && el.closest && el.closest(SKIP_SELECTOR)); } catch { return false; }
  }

  function translateTextNode(node) {
    if (!node || node.nodeType !== 3) return;
    var parent = node.parentNode;
    if (!parent || skipped(parent)) return;
    var raw = node.data;
    if (!norm(raw)) return;
    if (lang === 'ru') {
      if (node.__mixI18nOrig !== undefined && node.data === node.__mixI18nLast) node.data = node.__mixI18nOrig;
      return;
    }
    var out = translate(raw);
    if (norm(out) === norm(raw)) return;
    if (node.__mixI18nOrig === undefined || node.data !== node.__mixI18nLast) node.__mixI18nOrig = raw;
    var lead = (raw.match(/^\s*/) || [''])[0];
    var trail = (raw.match(/\s*$/) || [''])[0];
    node.data = lead + out + trail;
    node.__mixI18nLast = node.data;
  }

  function translateAttrs(el) {
    if (!el || el.nodeType !== 1 || skipped(el)) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var name = ATTRS[i];
      if (!el.hasAttribute(name)) continue;
      var raw = el.getAttribute(name);
      if (!norm(raw)) continue;
      if (lang === 'ru') {
        var prevRu = el.__mixI18nAttrs && el.__mixI18nAttrs[name];
        if (prevRu && prevRu.last === raw) { el.setAttribute(name, prevRu.orig); delete el.__mixI18nAttrs[name]; }
        continue;
      }
      var out = translate(raw);
      if (norm(out) === norm(raw)) continue;
      el.__mixI18nAttrs = el.__mixI18nAttrs || {};
      var prev = el.__mixI18nAttrs[name];
      if (!prev || prev.last !== raw) el.__mixI18nAttrs[name] = { orig: raw, last: out };
      el.setAttribute(name, out);
    }
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { translateTextNode(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) translateAttrs(root);
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = walker.nextNode())) {
      if (n.nodeType === 3) translateTextNode(n);
      else translateAttrs(n);
    }
  }

  function applyTitle() {
    if (!document.title) return;
    if (lang === 'ru') {
      if (titleOrig !== null) { document.title = titleOrig; titleOrig = null; }
      return;
    }
    if (titleOrig === null) titleOrig = document.title;
    var out = translate(titleOrig);
    if (norm(out) !== norm(titleOrig)) document.title = out;
  }

  function startObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver(function (mutations) {
      if (lang !== 'en') return;
      for (var i = 0; i < mutations.length; i++) {
        var m = mutations[i];
        if (m.type !== 'childList') continue;
        for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function stopObserver() {
    if (observer) { observer.disconnect(); observer = null; }
  }

  function apply(nextLang) {
    var code = String(nextLang || 'ru').toLowerCase();
    lang = (code === 'ru' || CATALOG[code]) ? code : 'ru';
    try { document.documentElement.lang = lang; } catch { /* ignore */ }
    applyTitle();
    if (document.body) walk(document.body);
    if (lang !== 'ru') startObserver(); else stopObserver();
  }

  window.MIX_I18N = {
    apply: apply,
    translate: translate,
    registerCatalog: registerCatalog,
    languages: languages,
    get lang() { return lang; },
  };
})();
