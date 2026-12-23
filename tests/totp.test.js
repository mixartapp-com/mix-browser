const test = require('node:test');
const assert = require('node:assert/strict');
const totp = require('../totp');

const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // '12345678901234567890'

test('totp: RFC 6238 SHA-1 vectors', async () => {
  assert.equal(await totp.totp(RFC_SECRET, 59 * 1000, { digits: 8 }), '94287082');
  assert.equal(await totp.totp(RFC_SECRET, 59 * 1000, { digits: 6 }), '287082');
  assert.equal(await totp.totp(RFC_SECRET, 1111111109 * 1000, { digits: 8 }), '07081804');
});

test('totp: base32 and countdown', () => {
  assert.equal(totp.base32Decode('JBSWY3DPEHPK3PXP').length, 10);
  assert.equal(totp.secondsLeft(59 * 1000, 30), 1);
  assert.equal(totp.secondsLeft(0, 30), 30);
});
