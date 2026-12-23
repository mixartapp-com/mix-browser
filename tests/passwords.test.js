const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Изолированный каталог данных до загрузки модуля (config читает env при require).
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-passwords-'));
process.env.MIX_USER_DATA_DIR = dir;
const bf = require('../search-engine/browser-features');

test('passwords: encrypted roundtrip and metadata-only list', () => {
  bf.passwordManager.setPassword('https://example.com', 'user', 'secret-123');
  assert.equal(bf.passwordManager.getPassword('https://example.com', 'user'), 'secret-123');

  const list = bf.passwordManager.listPasswords();
  const item = list.find((p) => p.origin === 'https://example.com');
  assert.ok(item);
  assert.equal(item.password, undefined);
  assert.equal(item.encrypted, undefined);
  assert.ok(['weak', 'medium', 'strong'].includes(item.strength));

  bf.passwordManager.deletePassword('https://example.com', 'user');
  assert.equal(bf.passwordManager.getPassword('https://example.com', 'user'), null);
});

test('passwords: AES-GCM detects tampering', () => {
  const enc = bf.encryptValue('hello');
  assert.equal(JSON.stringify(enc).includes('hello'), false);
  assert.equal(bf.decryptValue(enc), 'hello');
  enc.encrypted = Buffer.from('tampered').toString('base64');
  assert.equal(bf.decryptValue(enc), null);
});

test('notes: encrypted roundtrip and metadata-only list', () => {
  const r = bf.noteManager.setNote(null, 'Title', 'secret note');
  assert.equal(r.success, true);
  const list = bf.noteManager.listNotes();
  assert.equal(list.length, 1);
  assert.equal(list[0].title, 'Title');
  assert.equal(list[0].encrypted, undefined);
  assert.equal(bf.noteManager.getNote(r.id), 'secret note');
  bf.noteManager.deleteNote(r.id);
  assert.equal(bf.noteManager.listNotes().length, 0);
});

test('otp: encrypted roundtrip and list', () => {
  const r = bf.otpManager.set(null, 'Service', 'user', 'JBSWY3DPEHPK3PXP');
  assert.equal(r.success, true);
  const item = bf.otpManager.list().find((x) => x.id === r.id);
  assert.equal(item.secret, 'JBSWY3DPEHPK3PXP');
  assert.equal(item.encrypted, undefined);
  bf.otpManager.delete(r.id);
  assert.equal(bf.otpManager.list().length, 0);
});

test('passwords: generated password has requested length and charset', () => {
  const p = bf.passwordManager.generateSecurePassword(24);
  assert.equal(p.length, 24);
  assert.match(p, /^[A-Za-z0-9!@#$%^&*]+$/);
  assert.notEqual(bf.passwordManager.generateSecurePassword(24), p);
});

test.after(() => { fs.rmSync(dir, { recursive: true, force: true }); });
