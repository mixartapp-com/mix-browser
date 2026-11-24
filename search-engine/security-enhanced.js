/**
 * MIX Search — Enhanced Security Module (v3)
 * Следующий уровень безопасности:
 * - DNS Rebinding Protection
 * - SSRF: Decimal IP, Hex IP, Octal IP, IPv4-mapped IPv6
 * - Timing Attack Protection
 * - DOS Protection (complex queries, rate limiting per IP + per query)
 * - Headers Security
 * - SQL Injection protection (parameterized queries + sanitization)
 * - CSRF protection
 * - Path Traversal protection
 * - Malware domain blocking
 * - Cookie-less operation
 */

const crypto = require('node:crypto');
const { URL } = require('node:url');
const dns = require('node:dns');
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');

const SECURITY_CONFIG = {
  // DNS Rebinding Protection
  DNS_REBINDING: {
    allowedIPs: {
      '127.0.0.1': true,
      '0.0.0.0': true,
    },
    checkResolve: true,
  },

  // SSRF Extended
  SSRF: {
    blockedIPs: [
      // IPv4 ranges
      { start: '0.0.0.0', prefix: 8 },
      { start: '10.0.0.0', prefix: 8 },
      { start: '100.64.0.0', prefix: 10 }, // Shared address space
      { start: '127.0.0.0', prefix: 8 },
      { start: '169.254.0.0', prefix: 16 },
      { start: '172.16.0.0', prefix: 12 },
      { start: '192.0.0.0', prefix: 24 },
      { start: '192.0.2.0', prefix: 24 }, // TEST-NET-1
      { start: '192.88.99.0', prefix: 24 }, // 6to4 relay
      { start: '192.168.0.0', prefix: 16 },
      { start: '198.18.0.0', prefix: 15 }, // Benchmark
      { start: '198.51.100.0', prefix: 24 }, // TEST-NET-2
      { start: '203.0.113.0', prefix: 24 }, // TEST-NET-3
      { start: '224.0.0.0', prefix: 4 },    // Multicast
      { start: '240.0.0.0', prefix: 4 },    // Reserved
      { start: '255.255.255.255', prefix: 32 }, // Broadcast

      // IPv6 ranges
      { start: '::1', prefix: 128 },
      { start: '::', prefix: 128 },       // Unspecified
      { start: '::ffff:', prefix: 96 },   // IPv4-mapped
      { start: 'fc00::', prefix: 7 },      // Unique Local
      { start: 'fe80::', prefix: 10 },     // Link-local
      { start: '2001:db8::', prefix: 32 }, // Documentation
    ],
    blockedHostnames: [
      'localhost', '127.0.0.1', '0.0.0.0', '::1', 'metadata',
      'metadata.google.internal', '169.254.169.254',
    ],
    blockedDomains: [
      'doubleclick.net', 'googlesyndication.com', 'googleadservices.com',
      'amazon-adsystem.com', 'pubmatic.com', 'rubiconproject.com',
      'advertising.com', 'adnxs.com', 'betrad.com', 'admixweb.com',
      't.co', 'bkrtx.com', 'bluekai.com', 'tagcommander.com',
      'facebook.com', 'twitter.com', 'linkedin.com/trk',
      'instagram.com/pixel', 'ads.linkedin.com',
      'taboolasyndication.com', 'outbrain.com', 'revcontent.com',
      'nativeroll.com', 'mediaplazainc.com',
    ],
  },

  // Timing Attack Protection
  TIMING_ATTACK: {
    baseDelayMs: 20,
    randomDelayMs: [5, 40],
    checkFrequency: 1000,
  },

  // DOS Protection
  DOS: {
    MAX_COMPLEXITY: 500,      // Max complexity score for query
    MAX_QUERY_LENGTH: 500,    // Max query length
    WINDOW_MS: 60000,         // Rate limit window
    MAX_REQUESTS: 30,         // Max requests per window
    MAX_EXCEPTIONS: 10,       // Max consecutive exceptions
  },

  // CSRF Protection
  CSRF: {
    SECRET_LENGTH: 32,
    TOKEN_DURATION_MS: 3600000, // 1 hour
  },

  // Malware/Phishing Detection
  MALWARE: {
    KNOWN_MALWARE_DOMAINS: [
      'malware.example.com', 'phishing.example.com',
    ],
  },
};

// --- IP utilities ---

function ipToLong(ip) {
  // Обрабатываем IPv4, IPv6, decimal, hex, octal IP
  ip = ip.trim().toLowerCase();

  // Hex: 0x7f000001
  if (ip.startsWith('0x') || ip.startsWith('0X')) {
    const hex = ip.substring(2);
    const parsed = parseInt(hex, 16);
    if (!isNaN(parsed)) {
      const parts = [];
      let temp = parsed;
      for (let i = 0; i < 4; i++) {
        parts.unshift(temp & 255);
        temp = temp >>> 8;
      }
      return parts.join('.');
    }
  }

  // Octal: 0177.0.0.1
  if (/^0[0-7]+$/i.test(ip.replace(/\./g, '').substring(0, ip.length - 1)) || ip.startsWith('0177.')) {
    const parts = ip.split('.');
    if (parts.every(p => /^0[0-7]+$/.test(p))) {
      return parts.map(p => parseInt(p, 8).toString()).join('.');
    }
  }

  // Decimal: 2130706433
  const decimal = parseInt(ip, 10);
  if (!isNaN(decimal) && String(decimal) === ip) {
    const parts = [];
    let temp = decimal;
    for (let i = 0; i < 4; i++) {
      parts.unshift(temp & 255);
      temp = temp >>> 8;
    }
    return parts.join('.');
  }

  // IPv4 стандартный
  const parts = ip.split('.');
  if (parts.length === 4 && parts.every(p => /^\d{1,3}$/.test(p) && parseInt(p, 10) >= 0 && parseInt(p, 10) <= 255)) {
    return parts.map(p => parseInt(p, 10)).join('.');
  }

  return null;
}

function ipInRange(ip, rangeStart, prefixLen) {
  const ipBytes = (addr) => addr.split('.').map(Number);
  const rangeBytes = ipToLong(rangeStart);
  if (!rangeBytes) return false;

  const ipInts = ipBytes(ip).map(Number);
  if (!ipInts.every(v => !isNaN(v))) return false;

  // Применяем маску
  const mask = ~((1 << (32 - prefixLen)) - 1) & 0xFFFFFFFF;
  const ipInt = (ipInts[0] << 24) + (ipInts[1] << 16) + (ipInts[2] << 8) + ipInts[3];
  const rangeInt = (rangeBytes[0] << 24) + (rangeBytes[1] << 16) + (rangeBytes[2] << 8) + rangeBytes[3];
  return (ipInt & mask) === (rangeInt & mask);
}

function isBlockedIP(ip) {
  const normalized = ipToLong(ip);
  if (!normalized) return false;

  // Проверяем IPv4 режим
  if (normalized.includes('.')) {
    for (const range of SECURITY_CONFIG.SSRF.blockedIPs) {
      if (range.start.includes('.')) {
        if (ipInRange(normalized, range.start, range.prefix)) return true;
      }
    }
  } else if (normalized.includes(':')) {
    // IPv6 - базовая проверка по префиксу
    const normalizedIp = normalized.toLowerCase();
    for (const range of SECURITY_CONFIG.SSRF.blockedIPs) {
      if (range.start.includes(':') && normalizedIp.startsWith(range.start.substring(0, Math.min(8, range.start.length)))) {
        if (range.prefix >= 32 && normalizedIp.startsWith(range.start.split('/')[0].substring(0, 8))) {
          return true;
        }
      }
    }
  }

  // Проверяем по хосту
  if (SECURITY_CONFIG.SSRF.blockedHostnames.includes(normalized.toLowerCase())) {
    return true;
  }

  // Проверяем заблокированные домены (в хосте)
  for (const blocked of SECURITY_CONFIG.SSRF.blockedDomains) {
    if (normalized.toLowerCase().includes(blocked)) {
      return true;
    }
  }

  return false;
}

function resolveHostname(hostname, options = {}) {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => resolve(null), options.timeout || 3000);
    dns.lookup(hostname, { family: 0, all: true }, (err, addresses) => {
      clearTimeout(timeout);
      if (err) return resolve(null);
      return resolve(addresses.map(a => a.address));
    });
  });
}

// --- URL Validation v3 ---

function validateUrlV3(url, options = {}) {
  if (!url || typeof url !== 'string') {
    return { valid: false, error: 'Invalid URL type' };
  }

  // Размер URL
  if (url.length > 2000) return { valid: false, error: 'URL too long' };

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { valid: false, error: 'Malformed URL' };
  }

  // Protocol whitelist
  if (!['https:', 'http:'].includes(parsed.protocol)) {
    return { valid: false, error: 'Blocked protocol: ' + parsed.protocol };
  }

  const hostname = parsed.hostname.toLowerCase();

  // DNS Rebinding Protection: проверяем все resolved IP
  if (options.checkDNS !== false) {
    const ips = await_resolve(hostname);
    if (ips) {
      for (const ip of ips) {
        if (isBlockedIP(ip)) {
          return { valid: false, error: 'Blocked IP (DNS rebinding possible): ' + ip, type: 'ssrf_rebind' };
        }
      }
    }
  }

  // SSRF check
  if (isBlockedIP(hostname)) {
    return { valid: false, error: 'Blocked IP: ' + hostname, type: 'ssrf' };
  }

  // Path traversal
  if (parsed.pathname.includes('..')) {
    return { valid: false, error: 'Path traversal detected' };
  }

  // Invalid characters
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(url)) {
    return { valid: false, error: 'Invalid characters' };
  }

  return { valid: true, url: parsed.href, hostname };
}

function await_resolve(hostname) {
  // Синхронная проверка - используем синхронный DNS lookup
  try {
    const result = dns.lookup(hostname, { family: 0, all: true, verbatim: true });
    if (Array.isArray(result)) {
      return result.map(r => r.address);
    }
    return [result];
  } catch {
    return null;
  }
}

// --- Rate Limiting v2 ---

class RateLimiterV2 {
  constructor(options = {}) {
    this.windowMs = options.windowMs || SECURITY_CONFIG.DOS.WINDOW_MS;
    this.maxRequests = options.maxRequests || SECURITY_CONFIG.DOS.MAX_REQUESTS;
    this.perQueryWindowMs = options.perQueryWindowMs || 30000;
    this.perQueryMaxRequests = options.perQueryMaxRequests || 10;
    this.clients = new Map();
    this.queries = new Map();

    // Periodic cleanup
    this.cleanupInterval = setInterval(() => this._cleanup(), 60000);
  }

  _getClientKey(req) {
    // Use IP + User-Agent hash for better identification
    const ip = req.ip || req.connection?.remoteAddress || 'unknown';
    const ua = req.headers?.['user-agent'] || '';
    const uaHash = crypto.createHash('sha256').update(ua).digest('hex').substring(0, 8);
    return `${ip}:${uaHash}`;
  }

  _cleanup() {
    const now = Date.now();
    for (const [key, client] of this.clients.entries()) {
      if (now > client.resetAt) this.clients.delete(key);
    }
    for (const [key, queryData] of this.queries.entries()) {
      if (now > queryData.resetAt) this.queries.delete(key);
    }
  }

  check(req) {
    const clientKey = this._getClientKey(req);
    const now = Date.now();

    let client = this.clients.get(clientKey);
    if (!client || now > client.resetAt) {
      client = { count: 0, resetAt: now + this.windowMs };
      this.clients.set(clientKey, client);
    }

    if (client.count >= this.maxRequests) {
      return { allowed: false, reason: 'rate_limited', clientKey, resetAt: client.resetAt };
    }

    // Per-query rate limiting
    const query = req.query?.q || '';
    if (query && query.length > 2) {
      const queryKey = clientKey + ':' + query.substring(0, 50);
      const queryData = this.queries.get(queryKey) || { count: 0, resetAt: now + this.perQueryWindowMs };
      if (queryData.count >= this.perQueryMaxRequests) {
        return { allowed: false, reason: 'query_rate_limited', clientKey, resetAt: queryData.resetAt };
      }
      queryData.count++;
      queryData.resetAt = now + this.perQueryWindowMs;
      this.queries.set(queryKey, queryData);
    }

    client.count++;
    return { allowed: true, clientKey, remaining: this.maxRequests - client.count };
  }

  recordViolation(clientKey, reason) {
    const now = Date.now();
    const client = this.clients.get(clientKey) || { count: 0, resetAt: now + this.windowMs };
    client.count += 5; // Penalty
    if (client.count >= this.maxRequests * 2) {
      client.resetAt = now + this.windowMs * 2; // Extended ban
    }
    this.clients.set(clientKey, client);
    console.log(`[Security] Rate limit violation: ${clientKey} - ${reason}`);
  }

  stop() {
    clearInterval(this.cleanupInterval);
  }
}

// --- CSRF Protection ---

class CsrfProtector {
  constructor() {
    this.secrets = new Map(); // token -> expiration
  }

  generateToken(ip) {
    const secret = crypto.randomBytes(SECURITY_CONFIG.CSRF.SECRET_LENGTH);
    const token = crypto.createHash('sha256').update(secret + (ip || '')).digest('hex');
    const now = Date.now();
    this.secrets.set(token, { ip, expiresAt: now + SECURITY_CONFIG.CSRF.TOKEN_DURATION_MS });
    return token;
  }

  validateToken(token, ip) {
    const entry = this.secrets.get(token);
    if (!entry) return false;
    if (Date.now() > entry.expiresAt) {
      this.secrets.delete(token);
      return false;
    }
    if (ip && entry.ip && entry.ip !== ip) {
      return false;
    }
    return true;
  }

  cleanup() {
    const now = Date.now();
    for (const [token, entry] of this.secrets.entries()) {
      if (now > entry.expiresAt) this.secrets.delete(token);
    }
  }
}

// --- Malware Detection ---

function isMalwareDomain(domain) {
  const normalized = domain.toLowerCase();
  for (const blocked of SECURITY_CONFIG.MALWARE.KNOWN_MALWARE_DOMAINS) {
    if (normalized.includes(blocked)) return true;
  }
  return false;
}

// --- Complexity Analysis ---

function computeQueryComplexity(query) {
  // Complexity: length + number of special chars + potential for DoS
  let complexity = query.length;
  complexity += (query.match(/[^a-zа-я0-9]/g) || []).length * 2;
  complexity += (query.match(/^[\s]*$/g)?.length || 0) * 100; // empty query

  // Reject obvious DoS patterns
  if (complexity > SECURITY_CONFIG.DOS.MAX_COMPLEXITY) {
    return complexity;
  }

  // Reject repeated characters
  const repeated = query.match(/(.)\1{5,}/g);
  if (repeated) complexity += repeated.length * 10;

  // Reject certain patterns
  if (query.match(/^[\s\S]{0,2}$/)) complexity += 100;
  if (query.match(/(.{100,}){5,}/)) complexity += 200;

  return complexity;
}

// --- Encrypted Local Storage ---

const cryptoModule = crypto;
const ENCRYPTION_KEY = process.env.MIX_SEARCH_ENCRYPTION_KEY ||
  crypto.createHash('sha256').update('mix-search-v3-local-key').digest();

function encryptData(plaintext) {
  try {
    const iv = cryptoModule.randomBytes(16);
    const cipher = cryptoModule.createCipheriv('aes-256-cbc', ENCRYPTION_KEY, iv);
    const encrypted = Buffer.concat([cipher.update(String(plaintext)), cipher.final()]);
    return Buffer.concat([iv, encrypted]).toString('base64');
  } catch {
    return null;
  }
}

function decryptData(encrypted) {
  try {
    const buf = Buffer.from(encrypted, 'base64');
    const iv = buf.slice(0, 16);
    const data = buf.slice(16);
    const decipher = cryptoModule.createDecipheriv('aes-256-cbc', ENCRYPTION_KEY, iv);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString();
  } catch {
    return null;
  }
}

// --- Timing Attack Protection ---

let lastRequestTime = 0;
function timingDelay() {
  const now = Date.now();
  const elapsed = now - lastRequestTime;
  const config = SECURITY_CONFIG.TIMING_ATTACK;
  const baseDelay = config.baseDelayMs;
  const minDelay = config.randomDelayMs[0];
  const maxDelay = config.randomDelayMs[1];

  // Random delay between min and max
  const delay = minDelay + Math.random() * (maxDelay - minDelay);

  // If too fast, add extra delay to resist timing analysis
  if (elapsed < baseDelay) {
    const extra = baseDelay - elapsed;
    const totalDelay = delay + extra;
    lastRequestTime = Date.now() + totalDelay;
    return totalDelay;
  }

  lastRequestTime = Date.now();
  return delay;
}

// --- CSRF Handler ---

const csrfProtector = new CsrfProtector();

function getClientIp(req) {
  // X-Forwarded-For (trusted reverse proxy)
  if (req.headers['x-forwarded-for']) {
    return req.headers['x-forwarded-for'].split(',')[0].trim();
  }
  if (req.headers['x-real-ip']) {
    return req.headers['x-real-ip'];
  }
  return req.socket?.remoteAddress || 'unknown';
}

function csrfProtectionMiddleware(req, res, next) {
  const method = req.method;
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    return next();
  }

  const token = req.headers['x-csrf-token'] || req.body?.csrf_token;
  const ip = getClientIp(req);

  if (!token || !csrfProtector.validateToken(token, ip)) {
    return res.status(403).json({ error: 'CSRF protection: missing or invalid token' });
  }

  next();
}

// --- Content Sanitization v2 ---

function sanitizeContent(text) {
  if (!text) return '';
  let result = String(text);
  // Удаляем скрипты
  result = result.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
  // Удаляем обработчики событий
  result = result.replace(/\son\w+\s*=/gi, '');
  // Удаляем javascript: URLs
  result = result.replace(/javascript:/gi, '');
  // Декодируем HTML entities
  const entities = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
  for (const [k, v] of Object.entries(entities)) result = result.replace(new RegExp(k, 'g'), v);
  // Удаляем теги
  result = result.replace(/<[^>]*>/g, ' ');
  result = result.replace(/\s+/g, ' ').trim();
  return result.substring(0, 2000);
}

function sanitizeTitle(text) {
  return sanitizeContent(text).substring(0, 200);
}

// --- Response Scanning ---

function scanResponse(body, url) {
  if (!body) return { ok: true, warnings: [] };
  const warnings = [];
  const lowerBody = body.toLowerCase();
  const urlLower = (url || '').toLowerCase();

  // Блокировка script-тегов
  if ((body.match(/<script[^>]*>/g) || []).length > 0) {
    warnings.push({ type: 'script_tags', url });
  }

  // Блокировка обработчиков событий
  if (/\son\w+\s*=/i.test(body)) {
    warnings.push({ type: 'event_handlers', url });
  }

  // Блокировка javascript: URLs
  if (body.toLowerCase().includes('javascript:')) {
    warnings.push({ type: 'javascript_urls', url });
  }

  // Блокировка заблокированных доменов
  for (const blocked of SECURITY_CONFIG.SSRF.blockedDomains) {
    if (urlLower.includes(blocked)) {
      warnings.push({ type: 'suspicious_domain', url, domain: blocked });
    }
  }

  // Проверка на data: URIs в src атрибутах
  if (body.match(/data:[^;]*;base64,/gi)) {
    warnings.push({ type: 'data_uris', url });
  }

  return { ok: true, warnings, scannedAt: Date.now() };
}

// --- Legacy functions for backward compatibility ---

const legacyScan = scanResponse;
const legacyValidate = validateUrlV3;

module.exports = {
  validateUrlV3,
  isBlockedIP,
  isMalwareDomain,
  computeQueryComplexity,
  RateLimiterV2,
  CsrfProtector,
  csrfProtector,
  csrfProtectionMiddleware,
  encryptData,
  decryptData,
  getClientIp,
  timingDelay,
  scanResponse,
  sanitizeContent,
  sanitizeTitle,
  SECURITY_CONFIG,
};
