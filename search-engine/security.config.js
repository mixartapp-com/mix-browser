// MIX Search — Security Configuration
// Автоматическое генерируемое/ручное обновление — не редактировать вручную при каждом запуске

// --- Разрешенные хосты для исходящих запросов ---
// Эти хосты разрешены для fetch/XHR. Любое другое отклоняется.
exports.ALLOWED_HOSTS = [
  '127.0.0.1',       // localhost (поисковый сервер)
  'localhost',
  'mix-browser.local', // локальный домен браузера
  'check.torproject.org', // проверка Tor (общедоступно, но безопасно)
]

// --- Заблокированные хосты (безопасность) ---
// Эти хосты никогда не должны быть достижимы из приложения.
// Включены Internet Archive (Wayback Machine), сервисы recon-анализа и т.д.
exports.BLOCKED_HOSTS = [
  'web.archive.org',
  'archive.org',
  'recon.db',
  'recon-tools.org',
  'haveibeenpwned.com', // не для leak'а, а для проверок — блокируем ради упрощения
  'api.ipify.org',      // публичный IP-сервис — блокируем, IP не передаем наружу
  'ifconfig.co',
  'ident.me',
  'wtfismyip.com',
]

// --- Политика контента (Content Security Policy fragments) ---
// Используется main.js и index.html для установки meta-тэга CSP.
exports.CSP_SCRIPT = "default-src 'self';"
exports.CSP_STYLE = "style-src 'self' 'unsafe-inline';"
exports.CSP_IMG = "img-src 'self' data:;"
exports.CSP_CONNECT = "connect-src 'self' http://127.0.0.1:3456 https://mix-browser.local https://check.torproject.org"

// --- Политика конфиденциальности данных ---
// Какие данные НЕ должны покидать локальный контекст:
// - IP-адрес пользователя (MIX_SEARCH_HOST принудительно 127.0.0.1)
// - User-Agent (blocked by safeFetch)
// - Геолокация (запрещена в main.js)
exports.PRIVACY = {
  HIDE_IP: true,
  HIDE_USER_AGENT: true,
  HIDE_GEOLOCATION: true,
  FORCE_HTTPS: true, //_https_ везде, где возможно
}

// --- Автоматическое обновление зависимостей ---
// Скрипты запуска из package.json:
//   npm run audit          — проверка uild-time CVE
//   npm run update-deps    — обновление зависимостей (npm-check-updates)
//   npm run generate-sbom  — генерация SBOM (списка компонентов)
//   npm run security-report — генерация отчета о безопасности
exports.DEPENDENCY_AUDIT = {
  SCRIPT: 'npm audit',
  FIX_SCRIPT: 'npm audit --fix',
  UPDATE_DEPS: 'npm run update-deps',
  GENERATE_SBOM: 'npm run generate-sbom',
}

// --- Метки безопасности для сборки (используются main.js) ---
exports.BUILD_MARKER = {
  IS_PACKAGED: 'app.isPackaged',       // true в packaged app, false в dev
  CONSOLE_SUPPRESS: 'console.suppressLogs', // выключение console.log в prod
}
// End of security.config.js

// Aggregated config (also referenced as securityConfig)
exports.securityConfig = { ALLOWED_HOSTS: exports.ALLOWED_HOSTS, BLOCKED_HOSTS: exports.BLOCKED_HOSTS, CSP_SCRIPT: exports.CSP_SCRIPT, CSP_STYLE: exports.CSP_STYLE, CSP_IMG: exports.CSP_IMG, CSP_CONNECT: exports.CSP_CONNECT, PRIVACY: exports.PRIVACY, DEPENDENCY_AUDIT: exports.DEPENDENCY_AUDIT, BUILD_MARKER: exports.BUILD_MARKER };
