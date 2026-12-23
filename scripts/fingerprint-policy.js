// Политика режимов защиты отпечатка (fingerprint protection).
//
// Режим определяет, насколько агрессивно подменять отпечаток браузера:
//   off      — ничего не подменяем (страница видит настоящий отпечаток);
//   standard — базовый набор (UA-платформа, языки, часовой пояс …);
//   strict   — максимальная маскировка (включая «редкие» параметры).
//
// Приоритеты: страница входа (isAuth) всегда получает 'off' — иначе
// провайдеры OAuth ругаются «This browser or app may not be secure»
// (см. scripts/auth-policy.js). Дальше решает явный переключатель щита
// (shieldEntry.fingerprint), затем общий пресет настроек.
//
// Чистые функции, покрыты тестами tests/fingerprint-policy.test.js.

const MODES = ['off', 'standard', 'strict'];
const { isAuthUrl } = require('./auth-policy');

// Приводит произвольное значение к одному из MODES. Неизвестное или
// отсутствующее значение трактуется как 'standard' (защита включена).
function normalizeMode(raw) {
  const s = String(raw == null ? '' : raw).toLowerCase().trim();
  return MODES.includes(s) ? s : 'standard';
}

// Итоговый режим для конкретного захода на страницу.
// options: { preset?, shieldEntry?: { fingerprint?: boolean }, isAuth? }
function effectiveFingerprintMode(options) {
  const opts = options || {};
  const { preset, shieldEntry, isAuth } = opts;
  if (isAuth) return 'off';

  const presetMode = normalizeMode(preset);
  const enabled = shieldEntry && shieldEntry.fingerprint !== undefined
    ? !!shieldEntry.fingerprint
    : presetMode !== 'off';

  if (!enabled) return 'off';
  if (presetMode === 'strict') return 'strict';
  return 'standard';
}

// Origin http(s)-URL или '' (file:, about:, data: не имеют origin для щита).
function originOfUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl));
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.origin;
  } catch { return ''; }
}

// Полный ответ гостевому preload по одному заходу на страницу.
// options: { preset?, shields?: {origin: {fingerprint?}}, url?, oauthCompat?, seed? }
function guestSettings(options) {
  const opts = options || {};
  const origin = originOfUrl(opts.url);
  const shieldEntry = (opts.shields && opts.shields[origin]) || {};
  const mode = effectiveFingerprintMode({
    preset: opts.preset,
    shieldEntry,
    isAuth: isAuthUrl(opts.url),
  });
  return {
    auth: opts.oauthCompat !== false,
    mode,
    seed: mode === 'off' ? '' : String(opts.seed || ''),
  };
}

module.exports = { MODES, normalizeMode, effectiveFingerprintMode, originOfUrl, guestSettings };
