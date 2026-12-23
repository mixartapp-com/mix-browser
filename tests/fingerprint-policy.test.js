const test = require('node:test');
const assert = require('node:assert/strict');
const { MODES, normalizeMode, effectiveFingerprintMode, guestSettings } = require('../scripts/fingerprint-policy');

test('fingerprint-policy: normalizeMode falls back to standard', () => {
  assert.deepEqual(MODES, ['off', 'standard', 'strict']);
  assert.equal(normalizeMode('STRICT'), 'strict');
  assert.equal(normalizeMode('off'), 'off');
  assert.equal(normalizeMode('junk'), 'standard');
  assert.equal(normalizeMode(undefined), 'standard');
});

test('fingerprint-policy: auth always wins', () => {
  assert.equal(effectiveFingerprintMode({ preset: 'strict', shieldEntry: { fingerprint: true }, isAuth: true }), 'off');
});

test('fingerprint-policy: shield override wins over preset', () => {
  assert.equal(effectiveFingerprintMode({ preset: 'strict', shieldEntry: { fingerprint: false } }), 'off');
  assert.equal(effectiveFingerprintMode({ preset: 'off', shieldEntry: { fingerprint: true } }), 'standard');
});

test('fingerprint-policy: preset applies without override', () => {
  assert.equal(effectiveFingerprintMode({ preset: 'off' }), 'off');
  assert.equal(effectiveFingerprintMode({ preset: 'standard' }), 'standard');
  assert.equal(effectiveFingerprintMode({ preset: 'strict' }), 'strict');
  assert.equal(effectiveFingerprintMode({ preset: 'strict', shieldEntry: { fingerprint: true } }), 'strict');
});

test('fingerprint-policy: guestSettings resolves url, shields, auth and seed', () => {
  const shields = { 'https://bank.example': { fingerprint: false } };
  assert.deepEqual(
    guestSettings({ preset: 'strict', shields, url: 'https://bank.example/catalog', oauthCompat: true, seed: 'abc' }),
    { auth: true, mode: 'off', seed: '' }
  );
  assert.deepEqual(
    guestSettings({ preset: 'strict', shields: {}, url: 'https://news.example/', oauthCompat: true, seed: 'abc' }),
    { auth: true, mode: 'strict', seed: 'abc' }
  );
  assert.deepEqual(
    guestSettings({ preset: 'standard', shields, url: 'https://bank.example/', oauthCompat: false, seed: 'abc' }),
    { auth: false, mode: 'off', seed: '' }
  );
  assert.deepEqual(
    guestSettings({ preset: 'off', shields: {}, url: 'https://accounts.google.com/signin', oauthCompat: true, seed: 'abc' }),
    { auth: true, mode: 'off', seed: '' }
  );
  assert.deepEqual(
    guestSettings({ preset: 'off', shields: { 'https://on.example': { fingerprint: true } }, url: 'https://on.example/', oauthCompat: true, seed: 'abc' }),
    { auth: true, mode: 'standard', seed: 'abc' }
  );
});
