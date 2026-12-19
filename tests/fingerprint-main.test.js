const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');

test('main: fingerprint config and guest settings IPC are wired', () => {
  assert.match(main, /fingerprintProtection: 'standard'/);
  assert.match(main, /ipcMain\.on\('guest:settings'/);
  assert.match(main, /effectiveFingerprintMode\(/);
  assert.match(main, /isAuthUrl\(/);
});

test('ui: fingerprint preset selector is present and saved', () => {
  const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.match(index, /id="cfgFingerprintProtection"/);
  assert.match(app, /fingerprintProtection: elCfgFingerprintProtection/);
});

test('main: guest preload is always attached', () => {
  const block = (main.match(/will-attach-webview[\s\S]{0,900}/) || [''])[0];
  assert.match(block, /webPreferences\.preload = path\.join\(__dirname, 'guest-preload\.js'\)/);
  assert.doesNotMatch(block, /if \(get\('oauthCompat'\) !== false\) webPreferences\.preload/);
  // Preload должен исполняться и во вложенных фреймах, иначе same-origin
  // iframe видит нативные API. Node странице при этом не достаётся.
  assert.match(block, /webPreferences\.nodeIntegrationInSubFrames = true/);
  assert.match(block, /webPreferences\.nodeIntegration = false/);
  assert.match(block, /webPreferences\.sandbox = true/);
  assert.match(block, /webPreferences\.contextIsolation = true/);
});
