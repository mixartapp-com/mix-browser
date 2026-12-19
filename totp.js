// TOTP/HOTP на WebCrypto: используется и рендерером (window.MIX_TOTP), и тестами (require).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MIX_TOTP = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

  function base32Decode(input) {
    const s = String(input || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
    let bits = 0;
    let value = 0;
    const out = [];
    for (const ch of s) {
      const idx = B32.indexOf(ch);
      if (idx === -1) continue;
      value = (value << 5) | idx;
      bits += 5;
      if (bits >= 8) {
        out.push((value >>> (bits - 8)) & 0xff);
        bits -= 8;
      }
    }
    return new Uint8Array(out);
  }

  async function hmacSha1(keyBytes, msgBytes) {
    const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC', key, msgBytes));
  }

  async function hotp(secretBytes, counter, digits = 6) {
    const buf = new ArrayBuffer(8);
    const view = new DataView(buf);
    view.setUint32(0, Math.floor(counter / 0x100000000));
    view.setUint32(4, counter >>> 0);
    const mac = await hmacSha1(secretBytes, new Uint8Array(buf));
    const off = mac[mac.length - 1] & 0x0f;
    const bin = ((mac[off] & 0x7f) << 24) | (mac[off + 1] << 16) | (mac[off + 2] << 8) | mac[off + 3];
    return String(bin % Math.pow(10, digits)).padStart(digits, '0');
  }

  async function totp(secret, timeMs, opts) {
    const period = (opts && opts.period) || 30;
    const digits = (opts && opts.digits) || 6;
    const t = timeMs === undefined ? Date.now() : timeMs;
    const counter = Math.floor(t / 1000 / period);
    return hotp(base32Decode(secret), counter, digits);
  }

  function secondsLeft(timeMs, period) {
    const p = period || 30;
    const t = Math.floor((timeMs === undefined ? Date.now() : timeMs) / 1000);
    return p - (t % p);
  }

  return { base32Decode, hotp, totp, secondsLeft };
});
