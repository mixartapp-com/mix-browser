// Политика «чистого входа»: провайдеры OAuth/входа (Google, Яндекс, VK,
// Mail.ru, Microsoft, Apple, Facebook, GitHub …) блокируют вход из
// встроенных/подменённых браузеров ошибкой «This browser or app may not be
// secure». Чтобы не провоцировать её, для auth-хостов и auth-URL main и
// renderer НЕ применяют фингерпринт-спуф, блокировки рекламы/трекеров,
// срезку кук, DNT/Sec-GPC и перезапись Referrer — страница входа должна
// выглядеть как обычный Chrome, а не как замаскированный Electron.
//
// Чистые функции, покрыты тестами tests/auth-policy.test.js.

function normalizeHost(raw) {
  let h = String(raw || '').toLowerCase().trim().replace(/\.$/, '');
  // Отрезаем порт, если пришёл host:port.
  const colon = h.lastIndexOf(':');
  if (colon > -1 && /^\d+$/.test(h.slice(colon + 1))) h = h.slice(0, colon);
  return h;
}

// Известные IdP-хосты (суффиксы/паттерны по hostname).
const IDP_HOST_PATTERNS = [
  /(^|\.)accounts\.google\./, // accounts.google.com, .ru, .co.uk …
  /(^|\.)passport\.yandex\./, // passport.yandex.ru, .com, .kz …
  /(^|\.)(id|oauth)\.vk\.com$/,
  /(^|\.)(account|login|auth|id)\.mail\.ru$/,
  /(^|\.)login\.microsoftonline\.com$/,
  /(^|\.)login\.live\.com$/,
  /(^|\.)login\.windows\.net$/,
  /(^|\.)appleid\.apple\.com$/,
  /(^|\.)accounts\.youtube\.com$/,
];

// Первый лейбл hostname, типичный для страниц входа на любом сайте
// (login.example.com, auth.* , sso.*, signin.* …).
const LOGIN_FIRST_LABELS = new Set([
  'login', 'log-in', 'signin', 'sign-in', 'auth', 'oauth', 'oauth2',
  'accounts', 'account', 'passport', 'sso', 'id',
]);

// Сегменты пути, характерные для входа/OAuth на любом сайте
// (/login, /users/signin, /oauth/authorize, /dialog/oauth …).
const AUTH_PATH_PATTERN = /\/(?:login|log-in|signin|sign-in|oauth2?|authorize|auth)(?:\/|$)/i;

function isAuthHost(rawHost) {
  const h = normalizeHost(rawHost && String(rawHost).includes('://') ? hostOf(rawHost) : rawHost);
  if (!h) return false;
  if (IDP_HOST_PATTERNS.some((re) => re.test(h))) return true;
  const firstLabel = h.split('.')[0];
  return LOGIN_FIRST_LABELS.has(firstLabel);
}

function hostOf(rawUrl) {
  try { return new URL(String(rawUrl)).hostname.toLowerCase().replace(/\.$/, ''); } catch { return ''; }
}

function parseHttpUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ''));
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u;
  } catch { return null; }
}

// URL страницы входа / OAuth-попапа (не поисковые страницы и не ленты соцсетей).
function isAuthUrl(rawUrl) {
  const u = parseHttpUrl(rawUrl);
  if (!u) return false;
  if (isAuthHost(u.hostname)) return true;
  return AUTH_PATH_PATTERN.test(u.pathname || '');
}

// Дружелюбное имя провайдера для UI (подсказка над страницей входа).
function providerName(rawUrl) {
  const h = hostOf(rawUrl);
  if (!h) return '';
  if (/(^|\.)accounts\.google\.|google\./.test(h)) return 'Google';
  if (/(^|\.)passport\.yandex\.|yandex\./.test(h)) return 'Яндекс';
  if (/(^|\.)vk\.com$/.test(h)) return 'VK';
  if (/(^|\.)mail\.ru$/.test(h)) return 'Mail.ru';
  if (/microsoftonline\.com$|live\.com$|windows\.net$/.test(h)) return 'Microsoft';
  if (/appleid\.apple\.com$/.test(h)) return 'Apple';
  if (/(^|\.)facebook\.com$/.test(h)) return 'Facebook';
  if (/(^|\.)github\.com$/.test(h)) return 'GitHub';
  return h;
}

module.exports = { isAuthUrl, isAuthHost, providerName, hostOf, AUTH_PATH_PATTERN };
