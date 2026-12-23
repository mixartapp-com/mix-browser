'use strict';

// Конфигурация прокси: режимы direct/system/tor/custom, валидация и сборка
// аргумента для session.setProxy. Чистые функции без Electron — unit-тесты.
//
// Совместимость: старые настройки хранили только torEnabled/torProxy.
// resolveEffectiveProxy выводит режим из них, когда proxyMode не задан.

const MODES = ['direct', 'system', 'tor', 'custom'];
// Изолированные партиции вкладок с собственным прокси (независимо от глобального режима).
const TAB_TOR_PARTITION = 'persist:mix-tor';
const TAB_CUSTOM_PARTITION = 'persist:mix-proxy-custom';
const PROTOCOLS = ['http', 'https', 'socks5'];
const DEFAULT_TOR_PROXY = '127.0.0.1:9050';
const DEFAULT_BYPASS = '<local>';
const DEFAULT_PORT = 8080;

// Хост без схемы/порта/пути. IPv6 не поддерживается (как и в старом UI).
function cleanHost(value) {
  const host = String(value == null ? '' : value).trim().toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    .split('/')[0].split(':')[0].trim();
  if (!host || host.length > 253) return '';
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(host)) return '';
  if (host.includes('..')) return '';
  return host;
}

function cleanPort(value) {
  const port = parseInt(String(value == null ? '' : value), 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return port;
}

function parseHostPort(value) {
  const text = String(value || '').trim();
  const idx = text.lastIndexOf(':');
  if (idx <= 0 || idx === text.length - 1) return null;
  const host = cleanHost(text.slice(0, idx));
  const port = cleanPort(text.slice(idx + 1));
  if (!host || port === null) return null;
  return { host, port };
}

// Bypass-правила: только безопасные символы, пустой ввод → '<local>'.
// Токен '<local>' (Chromium: не проксировать локальные адреса) сохраняется как есть.
function sanitizeBypass(value) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw) return DEFAULT_BYPASS;
  const parts = raw.split(/<\s*local\s*>/gi);
  const cleanedParts = parts
    .map((part) => part.replace(/[^a-zA-Z0-9_*.,;:\/\-\s]/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const joined = cleanedParts.join(' <local> ');
  const result = joined || (parts.length > 1 ? '<local>' : '');
  return result.slice(0, 500) || DEFAULT_BYPASS;
}

function normalizeProxy(input) {
  const src = input && typeof input === 'object' ? input : {};
  const errors = [];

  let mode;
  if (MODES.includes(src.mode)) mode = src.mode;
  else if (src.torEnabled === true) mode = 'tor';
  else mode = 'direct';

  const torParsed = parseHostPort(src.torProxy);
  const torProxy = torParsed
    ? torParsed.host + ':' + torParsed.port
    : (String(src.torProxy == null ? '' : src.torProxy).trim() || DEFAULT_TOR_PROXY);
  if (mode === 'tor' && !torParsed) errors.push('invalid-tor-proxy');

  let protocol = 'http';
  if (PROTOCOLS.includes(src.protocol)) protocol = src.protocol;
  else if (src.protocol !== undefined && String(src.protocol) !== '') errors.push('invalid-protocol');

  const host = cleanHost(src.host);
  const port = cleanPort(src.port);
  if (mode === 'custom') {
    if (!host) errors.push('invalid-host');
    if (port === null) errors.push('invalid-port');
  }

  return {
    mode,
    protocol,
    host,
    port: port === null ? DEFAULT_PORT : port,
    bypass: sanitizeBypass(src.bypass),
    username: String(src.username == null ? '' : src.username).trim().slice(0, 128),
    torProxy,
    valid: errors.length === 0,
    errors,
  };
}

// Сырые значения из store → эффективная конфигурация с учётом legacy torEnabled.
function resolveEffectiveProxy(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const mode = MODES.includes(src.proxyMode)
    ? src.proxyMode
    : (src.torEnabled === true ? 'tor' : 'direct');
  return normalizeProxy({
    mode,
    torEnabled: mode === 'tor',
    torProxy: src.torProxy,
    protocol: src.proxyProtocol,
    host: src.proxyHost,
    port: src.proxyPort,
    bypass: src.proxyBypass,
    username: src.proxyUser,
  });
}

function buildElectronProxy(cfg) {
  const c = cfg && typeof cfg === 'object' && MODES.includes(cfg.mode) ? cfg : { mode: 'direct' };
  if (c.mode === 'system') return { mode: 'system' };
  if (c.mode === 'tor') {
    if (!parseHostPort(c.torProxy)) return { mode: 'direct' };
    return {
      mode: 'fixed_servers',
      proxyRules: 'socks5://' + String(c.torProxy).trim(),
      proxyBypassRules: sanitizeBypass(c.bypass),
    };
  }
  if (c.mode === 'custom') {
    const host = cleanHost(c.host);
    const port = cleanPort(c.port);
    if (!host || port === null) return { mode: 'direct' };
    const protocol = PROTOCOLS.includes(c.protocol) ? c.protocol : 'http';
    return {
      mode: 'fixed_servers',
      proxyRules: protocol + '://' + host + ':' + port,
      proxyBypassRules: sanitizeBypass(c.bypass),
    };
  }
  return { mode: 'direct' };
}

// Аргумент setProxy для изолированной Tor-сессии вкладки: всегда SOCKS5 на
// Tor-порт, независимо от глобального режима прокси.
function buildTorProxy(torProxy, bypass) {
  const parsed = parseHostPort(torProxy) || parseHostPort(DEFAULT_TOR_PROXY);
  if (!parsed) return { mode: 'direct' };
  return {
    mode: 'fixed_servers',
    proxyRules: 'socks5://' + parsed.host + ':' + parsed.port,
    proxyBypassRules: sanitizeBypass(bypass),
  };
}

// В renderer пароль не отдаём никогда — только флаг наличия.
function maskProxyForRenderer(cfg, hasPassword) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  return {
    mode: MODES.includes(c.mode) ? c.mode : 'direct',
    protocol: PROTOCOLS.includes(c.protocol) ? c.protocol : 'http',
    host: c.host || '',
    port: c.port || DEFAULT_PORT,
    bypass: c.bypass || DEFAULT_BYPASS,
    username: c.username || '',
    torProxy: c.torProxy || DEFAULT_TOR_PROXY,
    valid: c.valid !== false,
    hasPassword: !!hasPassword,
  };
}

module.exports = {
  MODES,
  PROTOCOLS,
  TAB_TOR_PARTITION,
  TAB_CUSTOM_PARTITION,
  DEFAULT_TOR_PROXY,
  DEFAULT_BYPASS,
  cleanHost,
  cleanPort,
  parseHostPort,
  sanitizeBypass,
  normalizeProxy,
  resolveEffectiveProxy,
  buildElectronProxy,
  buildTorProxy,
  maskProxyForRenderer,
};
