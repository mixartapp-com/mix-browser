const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-vault-'));
process.env.MIX_USER_DATA_DIR = dir;
const bf = require('../search-engine/browser-features');

test('vault: data key wraps and unwraps with the master password', () => {
  const dataKey = crypto.randomBytes(32);
  const vault = bf.wrapDataKey(dataKey, 'correct horse battery staple');
  assert.equal(vault.v, 1);
  assert.equal(vault.kdf, 'scrypt');
  assert.equal(Buffer.from(vault.wrapped, 'base64').includes(dataKey), false);
  assert.deepEqual(bf.unwrapDataKey(vault, 'correct horse battery staple'), dataKey);
  assert.throws(() => bf.unwrapDataKey(vault, 'wrong password'));
});

test('vault: file helpers roundtrip', () => {
  assert.equal(bf.vaultExists(), false);
  const dataKey = crypto.randomBytes(32);
  bf.writeVault(bf.wrapDataKey(dataKey, 'pw'));
  assert.equal(bf.vaultExists(), true);
  assert.ok(bf.readVault().salt);
  bf.removeVault();
  assert.equal(bf.vaultExists(), false);
});

test.after(() => { fs.rmSync(dir, { recursive: true, force: true }); });
