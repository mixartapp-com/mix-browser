/**
 * MIX Search — Генерация самоподписанных TLS-сертификатов для HTTPS
 * Использует openssl CLI (fallback — старые Node API).
 * Примечание: для работы в продакшене рекомендуется Let's Encrypt / Certbot
 * (см. DOMAIN_SETUP.md) — самоподписанные сертификаты подходят для теста и интранета.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');
const config = require('./config');

function ensureCertDir() {
  if (!fs.existsSync(config.CERT_DIR)) {
    fs.mkdirSync(config.CERT_DIR, { recursive: true });
  }
}

function generateSelfSignedCert() {
  ensureCertDir();

  // Проверяем, что сертификаты уже существуют
  if (fs.existsSync(config.CERT_PATH) && fs.existsSync(config.KEY_PATH)) {
    console.log('[HTTPS] Сертификаты уже существуют:', config.CERT_DIR);
    return { cert: config.CERT_PATH, key: config.KEY_PATH };
  }

  // --- Метод 1: openssl (стандарт для Linux/macOS/Windows с установленным openssl) ---
  try {
    execSync(
      [
        'openssl', 'req', '-x509',
        '-newkey', 'rsa:2048',
        '-keyout', `"${config.KEY_PATH}"`,
        '-out', `"${config.CERT_PATH}"`,
        '-days', '365',
        '-nodes',
        '-subj', `/CN=mix.example.com`,
        '-addext', `subjectAltName=DNS:localhost,DNS:mix.example.com,IP:127.0.0.1`,
        '2>&1',
      ].join(' '),
      { encoding: 'utf8', stdio: 'pipe' }
    );
    if (fs.existsSync(config.CERT_PATH) && fs.existsSync(config.KEY_PATH)) {
      console.log('[HTTPS] Самоподписанный сертификат сгенерирован (openssl):', config.CERT_DIR);
      return { cert: config.CERT_PATH, key: config.KEY_PATH };
    }
  } catch (e) {
    console.warn('[HTTPS] openssl недоступен, пробуем Node API:', e.message);
  }

  // --- Метод 2: старый Node API (только для старых Node, если openssl нет) ---
  try {
    const crypto = require('node:crypto');
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const cert = crypto.createSelfSignedCertificate?.(privateKey, publicKey, {
      days: 365,
      keyUsage: ['digitalSignature', 'keyEncipherment'],
    });
    if (cert) {
      fs.writeFileSync(config.CERT_PATH, cert);
      fs.writeFileSync(config.KEY_PATH, privateKey);
      console.log('[HTTPS] Самоподписанный сертификат сгенерирован (createSelfSignedCertificate):', config.CERT_DIR);
      return { cert: config.CERT_PATH, key: config.KEY_PATH };
    }
  } catch (e) {
    // ignore — fallback below
  }

  throw new Error('Не удалось сгенерировать сертификат: нет openssl или несовместимая версия Node. ' +
    'Установите openssl или используйте Let\'s Encrypt (см. DOMAIN_SETUP.md).');
}

function loadCert() {
  ensureCertDir();
  if (!fs.existsSync(config.CERT_PATH) || !fs.existsSync(config.KEY_PATH)) {
    generateSelfSignedCert();
  }
  return {
    cert: fs.readFileSync(config.CERT_PATH),
    key: fs.readFileSync(config.KEY_PATH),
  };
}

module.exports = { generateSelfSignedCert, loadCert, ensureCertDir };
